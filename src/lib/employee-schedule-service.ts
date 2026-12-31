import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { canManageEmployees, dateOnly, employeeToday } from "@/lib/employee-profile"
import { employeeTeams, employeeTeamSchema, hasEmployeeProfile, type EmployeeTeam } from "@/lib/employee-team"
import { employeeTeamUserWhere, employeeUserWhere } from "@/lib/employee-team-queries"
import { auditEmployee, EmployeeProfileError, lockEmployee } from "@/lib/employee-profile-service"
import { confirmScheduleHolidaySchema, publishScheduleSchema, scheduleAddDays, scheduleBlocksOverlap, scheduleTime, scheduleUserIdSchema, scheduleWeekSchema, type EmployeeSchedulePayload } from "@/lib/employee-schedule"

type Actor = { id: string; role: string }
// Conserva el lock histórico de Cafetería; Obrador publica su propia semana.
const weekLockKey = (team: EmployeeTeam, startsOn: string) => team === "COFFEE_SHOP" ? startsOn : `${team}:${startsOn}`

async function lockActiveScheduleUsers(tx: Prisma.TransactionClient, userIds: string[], team: EmployeeTeam) {
  if (!userIds.length) return []
  // La revocación modifica User sin tomar el lock laboral. FOR SHARE impide
  // que cambie el acceso entre la comprobación y la escritura del cuadrante.
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(userIds)}) ORDER BY "id" FOR SHARE`)
  const users = await tx.user.findMany({ where: { ...employeeTeamUserWhere(team), id: { in: userIds } }, select: { id: true } })
  return users.map((user) => user.id)
}

function access(actor: Actor) {
  if (!canManageEmployees(actor.role) && !hasEmployeeProfile(actor.role)) throw new EmployeeProfileError("No autorizado", 403)
}

export async function readEmployeeSchedule(actor: Actor, startsOn: string, requestedUserId?: string, requestedTeam?: EmployeeTeam): Promise<EmployeeSchedulePayload> {
  access(actor)
  scheduleWeekSchema.parse(startsOn)
  const manage = canManageEmployees(actor.role)
  const target = scheduleUserIdSchema.optional().parse(requestedUserId)
  const selectedTeam = employeeTeamSchema.optional().parse(requestedTeam)
  if (!manage && target && target !== actor.id) throw new EmployeeProfileError("No autorizado", 403)
  const userId = target ?? (!manage ? actor.id : undefined)
  // El perfil individual del gestor permite consultar históricos de bajas,
  // sin volver a incluirlos en el cuadrante conjunto ni permitir asignaciones.
  const from = new Date(`${startsOn}T00:00:00Z`)
  const to = new Date(`${scheduleAddDays(startsOn, 6)}T00:00:00Z`)
  return prisma.$transaction(async (tx) => {
    const team = selectedTeam ?? (!userId ? "COFFEE_SHOP" : undefined)
    // Perfil personal: ambos calendarios, siempre con propiedad en SQL.
    // La pertenencia limita asignaciones nuevas, no borra turnos históricos.
    const accountFilter = userId ? employeeUserWhere(!(manage && target)) : employeeTeamUserWhere(team!)
    const users = await tx.user.findMany({
      where: { ...accountFilter, ...(userId ? { id: userId } : {}) },
      select: { id: true, name: true, role: true, employeeProfile: { select: { startDate: true, teams: true } } },
      orderBy: { name: "asc" },
    })
    if (userId && !users.length) throw new EmployeeProfileError("Empleado no encontrado", 404)
    const personalTeams = userId ? employeeTeams(users[0].role, users[0].employeeProfile?.teams) : []
    if (userId && selectedTeam && !personalTeams.includes(selectedTeam)) throw new EmployeeProfileError("El perfil no pertenece al equipo seleccionado", 403)
    const visibleProfile = { user: accountFilter, ...(userId ? { userId } : {}) }
    const select = {
      team: true, revision: true, publishedAt: true, holidayDates: true,
      blocks: {
        where: { profile: visibleProfile },
        select: { id: true, date: true, startsAt: true, endsAt: true, profile: { select: { userId: true } } },
        orderBy: [{ date: "asc" }, { startsAt: "asc" }],
      },
    } satisfies Prisma.EmployeeScheduleWeekSelect
    const [weeks, vacations, references] = await Promise.all([
      userId ? tx.employeeScheduleWeek.findMany({
        where: {
          startsOn: from,
          ...(selectedTeam ? { team: selectedTeam } : { OR: [{ team: { in: personalTeams } }, { blocks: { some: { profile: visibleProfile } } }] }),
        },
        select, orderBy: { team: "asc" },
      }) : tx.employeeScheduleWeek.findUnique({
        where: { team_startsOn: { team: team!, startsOn: from } }, select,
      }).then((week) => week ? [week] : []),
      tx.employeeVacation.findMany({
        where: { cancelledAt: null, startsOn: { lte: to }, endsOn: { gte: from }, profile: visibleProfile },
        select: { startsOn: true, endsOn: true, profile: { select: { userId: true } } },
      }),
      !userId && users.length ? tx.employeeScheduleBlock.findMany({
        where: {
          week: { startsOn: from, team: { not: team! } }, date: { gte: from, lte: to },
          profile: { userId: { in: users.map((user) => user.id) }, user: employeeUserWhere() },
        },
        select: { id: true, date: true, startsAt: true, endsAt: true, profile: { select: { userId: true } }, week: { select: { team: true } } },
        orderBy: [{ date: "asc" }, { startsAt: "asc" }],
      }) : Promise.resolve([]),
    ])
    const published = weeks.map((week) => week.publishedAt.toISOString()).sort()
    return {
      team, combined: !!userId && !selectedTeam, startsOn,
      revision: Math.max(0, ...weeks.map((week) => week.revision)), publishedAt: published.at(-1) ?? null,
      weeks: weeks.map((week) => ({ team: week.team, revision: week.revision, publishedAt: week.publishedAt.toISOString() })),
      holidayDates: [...new Set(weeks.flatMap((week) => week.holidayDates))].sort(),
      employees: users.map((user) => ({
        id: user.id, name: user.name, startDate: user.employeeProfile ? dateOnly(user.employeeProfile.startDate) : null,
        teams: employeeTeams(user.role, user.employeeProfile?.teams),
      })),
      blocks: weeks.flatMap((week) => week.blocks.map((block) => ({
        id: block.id, team: week.team, holiday: week.holidayDates.includes(dateOnly(block.date)), startsAt: block.startsAt, endsAt: block.endsAt,
        userId: block.profile.userId, date: dateOnly(block.date),
      }))),
      referenceBlocks: references.map((block) => ({
        id: block.id, team: block.week.team, startsAt: block.startsAt, endsAt: block.endsAt, userId: block.profile.userId, date: dateOnly(block.date),
      })),
      vacations: vacations.map(({ profile, startsOn, endsOn }) => ({ userId: profile.userId, startsOn: dateOnly(startsOn), endsOn: dateOnly(endsOn) })),
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

export async function publishEmployeeSchedule(actor: Actor, body: unknown) {
  if (!canManageEmployees(actor.role)) throw new EmployeeProfileError("No autorizado", 403)
  const input = publishScheduleSchema.parse(body)
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432105, hashtext(${weekLockKey(input.team, input.startsOn)}))`)
    const startsOn = new Date(`${input.startsOn}T00:00:00Z`)
    const previous = await tx.employeeScheduleWeek.findUnique({ where: { team_startsOn: { team: input.team, startsOn } }, include: { blocks: { include: { profile: { select: { userId: true } } } } } })
    if ((previous?.revision ?? 0) !== input.expectedRevision) throw new EmployeeProfileError("Otro responsable ha cambiado esta semana. Recarga antes de publicar; tus cambios siguen en pantalla.", 409)
    const userIds = [...new Set(input.blocks.map((block) => block.userId))].sort()
    const knownUserIds = [...new Set([...userIds, ...(previous?.blocks ?? []).map((block) => block.profile.userId)])].sort()
    // Mismo bloqueo que altas/vacaciones; orden estable para evitar interbloqueos.
    for (const userId of knownUserIds) await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432104, hashtext(${userId}))`)
    const activeUserIds = await lockActiveScheduleUsers(tx, knownUserIds, input.team)
    const activeIds = new Set(activeUserIds)
    if (userIds.some((userId) => !activeIds.has(userId))) throw new EmployeeProfileError("El cuadrante contiene un empleado inactivo, sin acceso o de otro equipo. Recarga el equipo antes de publicar.", 409)
    const profiles = await tx.employeeProfile.findMany({ where: { userId: { in: userIds } }, select: { id: true, userId: true, startDate: true } })
    const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]))
    for (const block of input.blocks) {
      const profile = profileByUser.get(block.userId)
      if (!profile || block.date < dateOnly(profile.startDate)) throw new EmployeeProfileError("Configura la fecha de entrada y no asignes trabajo anterior al alta")
    }
    const vacations = await tx.employeeVacation.findMany({
      where: { profileId: { in: profiles.map((profile) => profile.id) }, cancelledAt: null, startsOn: { lte: new Date(`${scheduleAddDays(input.startsOn, 6)}T00:00:00Z`) }, endsOn: { gte: startsOn } },
      select: { profileId: true, startsOn: true, endsOn: true },
    })
    if (input.blocks.some((block) => vacations.some((period) => period.profileId === profileByUser.get(block.userId)?.id && block.date >= dateOnly(period.startsOn) && block.date <= dateOnly(period.endsOn)))) {
      throw new EmployeeProfileError("Hay bloques durante vacaciones registradas. Corrige el cuadrante antes de publicar.", 409)
    }
    // Tras adquirir los locks de persona, READ COMMITTED ve la última
    // publicación del otro equipo, incluso si se estaba publicando a la vez.
    const otherBlocks = userIds.length ? await tx.employeeScheduleBlock.findMany({
      where: {
        profileId: { in: profiles.map((profile) => profile.id) }, week: { team: { not: input.team } },
        date: { gte: startsOn, lte: new Date(`${scheduleAddDays(input.startsOn, 6)}T00:00:00Z`) },
      },
      select: { date: true, startsAt: true, endsAt: true, profile: { select: { userId: true } } },
    }) : []
    if (input.blocks.some((block) => otherBlocks.some((other) => scheduleBlocksOverlap(block, { ...other, date: dateOnly(other.date), userId: other.profile.userId })))) {
      throw new EmployeeProfileError("Hay turnos que se solapan con el otro equipo. Recarga ambos calendarios y corrige los horarios antes de publicar.", 409)
    }
    const values = { revision: input.expectedRevision + 1, holidayDates: [...new Set(input.holidayDates)].sort(), publishedAt: new Date() }
    const week = previous
      ? await tx.employeeScheduleWeek.update({ where: { id: previous.id }, data: values })
      : await tx.employeeScheduleWeek.create({ data: { team: input.team, startsOn, ...values } })
    // Los bloques ocultos de cuentas inactivas forman parte del histórico;
    // publicar el equipo activo no debe borrarlos por no venir en el formulario.
    await tx.employeeScheduleBlock.deleteMany({ where: { weekId: week.id, profile: { userId: { in: activeUserIds } } } })
    if (input.blocks.length) await tx.employeeScheduleBlock.createMany({ data: input.blocks.map((block) => ({
      weekId: week.id, profileId: profileByUser.get(block.userId)!.id,
      date: new Date(`${block.date}T00:00:00Z`), startsAt: block.startsAt, endsAt: block.endsAt,
    })) })
    await tx.auditEvent.create({ data: {
      actorId: actor.id, action: "EMPLOYEE_SCHEDULE_PUBLISHED", recordType: "EmployeeScheduleWeek", recordId: week.id,
      ...(previous ? { before: JSON.parse(JSON.stringify(previous)) as Prisma.InputJsonValue } : {}),
      after: JSON.parse(JSON.stringify({ ...input, ...values })) as Prisma.InputJsonValue,
    } })
    return { revision: week.revision, publishedAt: week.publishedAt.toISOString() }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 })
}

export async function confirmScheduleHoliday(actor: Actor, body: unknown) {
  if (!canManageEmployees(actor.role)) throw new EmployeeProfileError("No autorizado", 403)
  const input = confirmScheduleHolidaySchema.parse(body)
  if (input.date > employeeToday()) throw new EmployeeProfileError("No se puede confirmar trabajo futuro")
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432105, hashtext(${weekLockKey(input.team, input.startsOn)}))`)
    const week = await tx.employeeScheduleWeek.findUnique({
      where: { team_startsOn: { team: input.team, startsOn: new Date(`${input.startsOn}T00:00:00Z`) } },
      include: { blocks: { where: { profile: { userId: input.userId }, date: new Date(`${input.date}T00:00:00Z`) }, orderBy: { startsAt: "asc" } } },
    })
    if (!week || week.revision !== input.expectedRevision) throw new EmployeeProfileError("La semana ha cambiado. Recarga antes de confirmar asistencia.", 409)
    if (!week.holidayDates.includes(input.date) || !week.blocks.length) throw new EmployeeProfileError("No hay trabajo previsto en ese festivo publicado")
    await lockEmployee(tx, input.userId)
    if (!(await lockActiveScheduleUsers(tx, [input.userId], input.team)).includes(input.userId)) throw new EmployeeProfileError("No se puede confirmar un turno del cuadrante para un empleado inactivo, sin acceso o de otro equipo", 409)
    const profile = await tx.employeeProfile.findUnique({ where: { userId: input.userId } })
    if (!profile || input.date < dateOnly(profile.startDate)) throw new EmployeeProfileError("Fecha anterior al alta")
    const date = new Date(`${input.date}T00:00:00Z`)
    if (await tx.employeeVacation.findFirst({ where: { profileId: profile.id, cancelledAt: null, startsOn: { lte: date }, endsOn: { gte: date } } })) {
      throw new EmployeeProfileError("Ese día tiene vacaciones registradas", 409)
    }
    const where = { profileId_date: { profileId: profile.id, date } }
    const existing = await tx.employeeDay.findUnique({ where })
    if (existing?.worked && existing.holiday) return { ok: true, alreadyConfirmed: true }
    const saved = await tx.employeeDay.upsert({
      where,
      create: {
        profileId: profile.id, date, worked: true, holiday: true,
        schedule: week.blocks.map((block) => `${scheduleTime(block.startsAt)}–${scheduleTime(block.endsAt)}`).join(" / ").slice(0, 200),
      },
      update: { worked: true, holiday: true },
    })
    await auditEmployee(tx, actor.id, input.userId, "EMPLOYEE_DAY", { before: existing, after: saved, source: "WEEKLY_SCHEDULE" })
    return { ok: true, alreadyConfirmed: false }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
}
