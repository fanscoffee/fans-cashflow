import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { UserRole } from "@/lib/database-enums"
import { isRole } from "@/lib/roles"
import { canManageEmployees, dateOnly, employeeToday } from "@/lib/employee-profile"
import { auditEmployee, EmployeeProfileError, lockEmployee } from "@/lib/employee-profile-service"
import { confirmScheduleHolidaySchema, publishScheduleSchema, scheduleAddDays, scheduleTime, scheduleWeekSchema, type EmployeeSchedulePayload } from "@/lib/employee-schedule"

type Actor = { id: string; role: string }
function access(actor: Actor) {
  if (!canManageEmployees(actor.role) && !isRole(actor.role, UserRole.EMPLOYEE)) throw new EmployeeProfileError("No autorizado", 403)
}

export async function readEmployeeSchedule(actor: Actor, startsOn: string): Promise<EmployeeSchedulePayload> {
  access(actor)
  scheduleWeekSchema.parse(startsOn)
  const manage = canManageEmployees(actor.role)
  const from = new Date(`${startsOn}T00:00:00Z`)
  const to = new Date(`${scheduleAddDays(startsOn, 6)}T00:00:00Z`)
  return prisma.$transaction(async (tx) => {
    const [week, users, vacations] = await Promise.all([
      tx.employeeScheduleWeek.findUnique({
        where: { startsOn: from },
        select: {
          revision: true, publishedAt: true, holidayDates: true,
          blocks: {
            where: manage ? {} : { profile: { userId: actor.id } },
            select: { id: true, date: true, startsAt: true, endsAt: true, profile: { select: { userId: true } } },
            orderBy: [{ date: "asc" }, { startsAt: "asc" }],
          },
        },
      }),
      tx.user.findMany({
        where: { role: UserRole.EMPLOYEE, ...(!manage ? { id: actor.id } : {}) },
        select: { id: true, name: true, employeeProfile: { select: { startDate: true } } },
        orderBy: { name: "asc" },
      }),
      tx.employeeVacation.findMany({
        where: { cancelledAt: null, startsOn: { lte: to }, endsOn: { gte: from }, ...(!manage ? { profile: { userId: actor.id } } : {}) },
        select: { startsOn: true, endsOn: true, profile: { select: { userId: true } } },
      }),
    ])
    return {
      startsOn, revision: week?.revision ?? 0, publishedAt: week?.publishedAt.toISOString() ?? null,
      holidayDates: week?.holidayDates ?? [],
      employees: users.map((user) => ({ id: user.id, name: user.name, startDate: user.employeeProfile ? dateOnly(user.employeeProfile.startDate) : null })),
      blocks: (week?.blocks ?? []).map((block) => ({ id: block.id, startsAt: block.startsAt, endsAt: block.endsAt, userId: block.profile.userId, date: dateOnly(block.date) })),
      vacations: vacations.map(({ profile, startsOn, endsOn }) => ({ userId: profile.userId, startsOn: dateOnly(startsOn), endsOn: dateOnly(endsOn) })),
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

export async function publishEmployeeSchedule(actor: Actor, body: unknown) {
  if (!canManageEmployees(actor.role)) throw new EmployeeProfileError("No autorizado", 403)
  const input = publishScheduleSchema.parse(body)
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432105, hashtext(${input.startsOn}))`)
    const startsOn = new Date(`${input.startsOn}T00:00:00Z`)
    const previous = await tx.employeeScheduleWeek.findUnique({ where: { startsOn }, include: { blocks: true } })
    if ((previous?.revision ?? 0) !== input.expectedRevision) throw new EmployeeProfileError("Otro responsable ha cambiado esta semana. Recarga antes de publicar; tus cambios siguen en pantalla.", 409)
    const userIds = [...new Set(input.blocks.map((block) => block.userId))].sort()
    // Mismo bloqueo que altas/vacaciones; orden estable para evitar interbloqueos.
    for (const userId of userIds) await lockEmployee(tx, userId)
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
    const values = { revision: input.expectedRevision + 1, holidayDates: [...new Set(input.holidayDates)].sort(), publishedAt: new Date() }
    const week = previous
      ? await tx.employeeScheduleWeek.update({ where: { id: previous.id }, data: values })
      : await tx.employeeScheduleWeek.create({ data: { startsOn, ...values } })
    await tx.employeeScheduleBlock.deleteMany({ where: { weekId: week.id } })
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
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432105, hashtext(${input.startsOn}))`)
    const week = await tx.employeeScheduleWeek.findUnique({
      where: { startsOn: new Date(`${input.startsOn}T00:00:00Z`) },
      include: { blocks: { where: { profile: { userId: input.userId }, date: new Date(`${input.date}T00:00:00Z`) }, orderBy: { startsAt: "asc" } } },
    })
    if (!week || week.revision !== input.expectedRevision) throw new EmployeeProfileError("La semana ha cambiado. Recarga antes de confirmar asistencia.", 409)
    if (!week.holidayDates.includes(input.date) || !week.blocks.length) throw new EmployeeProfileError("No hay trabajo previsto en ese festivo publicado")
    await lockEmployee(tx, input.userId)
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
