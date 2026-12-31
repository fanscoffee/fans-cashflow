import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { employeeTeams, hasEmployeeProfile } from "@/lib/employee-team"
import { dateOnly, employeeCarryoverStartYear, employeeChangeSchema, employeeToday, vacationBalance } from "@/lib/employee-profile"

export class EmployeeProfileError extends Error {
  constructor(message: string, public readonly status = 400) { super(message) }
}

export async function lockEmployee(tx: Prisma.TransactionClient, userId: string) {
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432104, hashtext(${userId}))`)
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true } })
  if (!user || !hasEmployeeProfile(user.role)) throw new EmployeeProfileError("Empleado no encontrado", 404)
  return user
}

export async function auditEmployee(tx: Prisma.TransactionClient, actorId: string, userId: string, action: string, after: object) {
  await tx.auditEvent.create({ data: {
    actorId, action, recordType: "EmployeeProfile", recordId: userId,
    after: JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue,
  } })
}

export async function readEmployeeProfile(userId: string, year: number, includePayslips = true) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId }, select: { id: true, name: true, email: true, role: true },
    })
    if (!user || !hasEmployeeProfile(user.role)) throw new EmployeeProfileError("Empleado no encontrado", 404)
    const profile = await tx.employeeProfile.findUnique({ where: { userId } })
    const teams = employeeTeams(user.role, profile?.teams)
    const today = employeeToday()
    if (!profile) return { user: { id: user.id, name: user.name, email: user.email }, teams, profile: null, days: [], vacations: [], payslips: [], balance: null, year, today }
    const from = new Date(`${year}-01-01T00:00:00Z`)
    const to = new Date(`${year + 1}-01-01T00:00:00Z`)
    const calculationFrom = year > employeeCarryoverStartYear ? new Date(`${employeeCarryoverStartYear}-01-01T00:00:00Z`) : from
    const [historyDays, historyVacations, payslips] = await Promise.all([
      tx.employeeDay.findMany({ where: { profileId: profile.id, date: { gte: calculationFrom, lt: to } }, orderBy: { date: "asc" } }),
      tx.employeeVacation.findMany({ where: { profileId: profile.id, cancelledAt: null, startsOn: { lt: to }, endsOn: { gte: calculationFrom } }, orderBy: { startsOn: "asc" } }),
      includePayslips ? tx.employeePayslip.findMany({
        where: { profileId: profile.id, year, withdrawnAt: null },
        select: { id: true, year: true, month: true, fileName: true, createdAt: true },
        orderBy: [{ month: "desc" }, { createdAt: "desc" }],
      }) : Promise.resolve([]),
    ])
    const days = historyDays.filter((day) => day.date >= from && day.date < to)
    const vacations = historyVacations.filter((period) => period.startsOn < to && period.endsOn >= from)
    return {
      user: { id: user.id, name: user.name, email: user.email }, teams, profile, days, vacations, payslips, year, today,
      balance: vacationBalance(
        dateOnly(profile.startDate), year, today,
        historyVacations.map((period) => ({ startsOn: dateOnly(period.startsOn), endsOn: dateOnly(period.endsOn) })),
        historyDays,
      ),
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

function assertVersion(existing: { updatedAt: Date } | null, expected?: string) {
  if (existing && existing.updatedAt.toISOString() !== expected) {
    throw new EmployeeProfileError("El registro ha cambiado o ya existe. Actualiza la pantalla antes de editar.", 409)
  }
}

export async function changeEmployeeProfile(userId: string, actorId: string, body: unknown) {
  const input = employeeChangeSchema.parse(body)
  const date = (value: string) => new Date(`${value}T00:00:00Z`)
  return prisma.$transaction(async (tx) => {
    const user = await lockEmployee(tx, userId)
    const profile = await tx.employeeProfile.findUnique({ where: { userId } })
    if (input.action === "PROFILE") {
      assertVersion(profile, input.expectedUpdatedAt)
      // Do not silently move employment past existing work/vacation records.
      if (profile) {
        const [day, vacation, scheduled] = await Promise.all([
          tx.employeeDay.findFirst({ where: { profileId: profile.id, date: { lt: date(input.startDate) } }, select: { id: true } }),
          tx.employeeVacation.findFirst({ where: { profileId: profile.id, cancelledAt: null, startsOn: { lt: date(input.startDate) } }, select: { id: true } }),
          tx.employeeScheduleBlock.findFirst({ where: { profileId: profile.id, date: { lt: date(input.startDate) } }, select: { id: true } }),
        ])
        if (day || vacation || scheduled) throw new EmployeeProfileError("Hay jornadas, horarios publicados o vacaciones anteriores a esa fecha de entrada", 409)
      }
      const saved = await tx.employeeProfile.upsert({ where: { userId }, create: { userId, startDate: date(input.startDate) }, update: { startDate: date(input.startDate) } })
      await auditEmployee(tx, actorId, userId, "EMPLOYEE_START_DATE", { before: profile?.startDate ?? null, startDate: input.startDate })
      return saved
    }
    if (!profile) throw new EmployeeProfileError("Configura primero la fecha de entrada del empleado", 409)
    if (input.action === "TEAMS") {
      assertVersion(profile, input.expectedUpdatedAt)
      // Quitar un equipo no puede ocultar turnos presentes/futuros publicados.
      // Comparte lock de persona con ambas publicaciones y con vacaciones.
      const scheduled = await tx.employeeScheduleBlock.findFirst({
        where: { profileId: profile.id, date: { gte: date(employeeToday()) }, week: { team: { notIn: input.teams } } },
        select: { id: true },
      })
      if (scheduled) throw new EmployeeProfileError("Hay turnos publicados desde hoy en un equipo que quieres quitar. Corrige esos turnos antes de cambiar los equipos.", 409)
      const saved = await tx.employeeProfile.update({ where: { id: profile.id }, data: { teams: input.teams } })
      await auditEmployee(tx, actorId, userId, "EMPLOYEE_TEAMS", { before: employeeTeams(user.role, profile.teams), teams: input.teams })
      return saved
    }
    const startDate = dateOnly(profile.startDate)
    if (input.action === "DAY") {
      if (input.date < startDate) throw new EmployeeProfileError("El día es anterior a la fecha de entrada")
      if (input.worked && input.date > employeeToday()) throw new EmployeeProfileError("No se puede marcar como trabajado un día futuro")
      const existing = await tx.employeeDay.findUnique({ where: { profileId_date: { profileId: profile.id, date: date(input.date) } } })
      assertVersion(existing, input.expectedUpdatedAt)
      if (input.worked && await tx.employeeVacation.findFirst({ where: { profileId: profile.id, cancelledAt: null, startsOn: { lte: date(input.date) }, endsOn: { gte: date(input.date) } } })) {
        throw new EmployeeProfileError("Ese día tiene vacaciones registradas. Corrige el registro antes de marcarlo como trabajado.", 409)
      }
      const values = { date: date(input.date), schedule: input.schedule, worked: input.worked, holiday: input.holiday, holidayName: input.holiday ? input.holidayName : "", notes: input.notes }
      const saved = await tx.employeeDay.upsert({ where: { profileId_date: { profileId: profile.id, date: date(input.date) } }, create: { profileId: profile.id, ...values }, update: values })
      await auditEmployee(tx, actorId, userId, "EMPLOYEE_DAY", { before: existing, after: saved })
      return saved
    }
    if (input.action === "VACATION") {
      if (input.startsOn < startDate || input.endsOn < input.startsOn) throw new EmployeeProfileError("Periodo de vacaciones no válido")
      const overlap = await tx.employeeVacation.findFirst({ where: { profileId: profile.id, cancelledAt: null, startsOn: { lte: date(input.endsOn) }, endsOn: { gte: date(input.startsOn) } } })
      if (overlap) throw new EmployeeProfileError("Ya hay vacaciones registradas en ese periodo", 409)
      if (await tx.employeeDay.findFirst({ where: { profileId: profile.id, worked: true, date: { gte: date(input.startsOn), lte: date(input.endsOn) } } })) {
        throw new EmployeeProfileError("El periodo incluye días marcados como trabajados", 409)
      }
      const saved = await tx.employeeVacation.create({ data: { profileId: profile.id, startsOn: date(input.startsOn), endsOn: date(input.endsOn), notes: input.notes } })
      await auditEmployee(tx, actorId, userId, "EMPLOYEE_VACATION", saved)
      return saved
    }
    const existing = await tx.employeeVacation.findFirst({ where: { id: input.id, profileId: profile.id, cancelledAt: null } })
    if (!existing) throw new EmployeeProfileError("Vacaciones no encontradas", 404)
    await tx.employeeVacation.update({ where: { id: existing.id }, data: { cancelledAt: new Date() } })
    await auditEmployee(tx, actorId, userId, "EMPLOYEE_VACATION_CANCELLED", { id: existing.id, before: existing })
    return { id: existing.id }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
}
