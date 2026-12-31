import { z } from "zod"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { employeeTeamsSchema, hasEmployeeProfile, type EmployeeTeam } from "@/lib/employee-team"

export function canManageEmployees(role?: string) {
  return hasAnyRole(role, [UserRole.ADMIN, UserRole.PARTNER])
}

export function canReadEmployee(actor: { id: string; role: string }, userId: string) {
  return canManageEmployees(actor.role) || (hasEmployeeProfile(actor.role) && actor.id === userId)
}

export function employeeToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now)
  const part = (type: string) => parts.find((value) => value.type === type)!.value
  return `${part("year")}-${part("month")}-${part("day")}`
}

export const employeeDateSchema = z.string().regex(/^(19|20|21)\d{2}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}, "Fecha no válida")
export const employeeYearSchema = z.coerce.number().int().min(1900).max(2199)
export const payslipPeriodSchema = z.object({ year: employeeYearSchema, month: z.coerce.number().int().min(1).max(12) })
const version = z.string().datetime().optional()
export const employeeChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("PROFILE"), startDate: employeeDateSchema, expectedUpdatedAt: version }),
  z.object({ action: z.literal("TEAMS"), teams: employeeTeamsSchema, expectedUpdatedAt: z.string().datetime() }),
  z.object({
    action: z.literal("DAY"), date: employeeDateSchema, schedule: z.string().trim().max(200).default(""),
    worked: z.boolean(), holiday: z.boolean(), holidayName: z.string().trim().max(120).default(""),
    notes: z.string().trim().max(500).default(""), expectedUpdatedAt: version,
  }),
  z.object({ action: z.literal("VACATION"), startsOn: employeeDateSchema, endsOn: employeeDateSchema, notes: z.string().trim().max(500).default("") }),
  z.object({ action: z.literal("CANCEL_VACATION"), id: z.string().min(1) }),
])

const DAY = 86_400_000
export function dateOnly(value: Date | string) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10)
}
function dayNumber(value: string) { return new Date(`${value}T00:00:00Z`).getTime() / DAY }
function intersectionDays(start: string, end: string, from: string, to: string) {
  return Math.max(0, Math.min(dayNumber(end), dayNumber(to)) - Math.max(dayNumber(start), dayNumber(from)) + 1)
}
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
export const employeeCarryoverStartYear = 2026

export function accruedVacationDays(startDate: string, year: number, asOf: string) {
  let accrued = 0
  for (let month = 0; month < 12; month++) {
    const first = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
    const last = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10)
    const daysInMonth = dayNumber(last) - dayNumber(first) + 1
    accrued += 2.5 * intersectionDays(first, last, startDate, asOf) / daysInMonth
  }
  return round(Math.min(30, accrued))
}

export function vacationBalance(
  startDate: string,
  year: number,
  asOf: string,
  vacations: { startsOn: string; endsOn: string }[],
  days: { date: Date | string; worked: boolean; holiday: boolean }[] = [],
) {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  const tomorrow = new Date((dayNumber(asOf) + 1) * DAY).toISOString().slice(0, 10)
  const vacationEarned = accruedVacationDays(startDate, year, asOf)
  const vacationAnnual = accruedVacationDays(startDate, year, to)
  // Un festivo no acredita asistencia. Solo si se trabajó genera un día extra,
  // una vez por fecha y fuera del máximo ordinario de 30 días.
  const workedHolidayDates = [...new Set(days
    .filter((day) => day.worked && day.holiday)
    .map((day) => dateOnly(day.date))
    .filter((date) => date >= startDate && date <= asOf)
  )]
  const holidayEarned = workedHolidayDates.filter((date) => date >= from && date <= to).length
  let carryover = 0
  let carryoverAnnual = 0
  if (year > employeeCarryoverStartYear) {
    const firstYear = Math.max(employeeCarryoverStartYear, Number(startDate.slice(0, 4)))
    const carryFrom = startDate > `${employeeCarryoverStartYear}-01-01` ? startDate : `${employeeCarryoverStartYear}-01-01`
    const carryTo = `${year - 1}-12-31`
    // Los periodos anteriores, disfrutados o reservados, se descuentan una
    // sola vez; nunca se fabrican créditos anteriores al inicio acordado.
    const previousLeave = vacations.reduce((sum, period) => sum + intersectionDays(period.startsOn, period.endsOn, carryFrom, carryTo), 0)
    const previousHolidays = workedHolidayDates.filter((date) => date >= carryFrom && date <= carryTo).length
    let previousEarned = 0
    let previousAnnual = 0
    for (let previousYear = firstYear; previousYear < year; previousYear++) {
      previousEarned += accruedVacationDays(startDate, previousYear, asOf)
      previousAnnual += accruedVacationDays(startDate, previousYear, `${previousYear}-12-31`)
    }
    // En un año futuro distinguimos lo devengado hoy del arrastre previsto.
    // Los saldos negativos no se perdonan ni se ocultan al cambiar de año.
    carryover = round(previousEarned + previousHolidays - previousLeave)
    carryoverAnnual = round(previousAnnual + previousHolidays - previousLeave)
  }
  const earned = round(carryover + vacationEarned + holidayEarned)
  const annual = round(carryoverAnnual + vacationAnnual + holidayEarned)
  const taken = vacations.reduce((sum, period) => sum + intersectionDays(period.startsOn, period.endsOn, from, asOf < to ? asOf : to), 0)
  const reserved = vacations.reduce((sum, period) => sum + intersectionDays(period.startsOn, period.endsOn, tomorrow > from ? tomorrow : from, to), 0)
  return {
    carryover, carryoverAnnual, vacationEarned, vacationAnnual, holidayEarned, earned, annual, taken, reserved,
    available: round(earned - taken - reserved),
    annualRemaining: round(annual - taken - reserved),
  }
}

export type EmployeeBalance = ReturnType<typeof vacationBalance>
export interface EmployeeProfilePayload {
  teams?: EmployeeTeam[]
  user: { id: string; name: string | null; email: string }
  profile: { id: string; startDate: string; updatedAt: string } | null
  days: { id: string; date: string; schedule: string; worked: boolean; holiday: boolean; holidayName: string; notes: string; updatedAt: string }[]
  vacations: { id: string; startsOn: string; endsOn: string; notes: string }[]
  payslips: { id: string; year: number; month: number; fileName: string; createdAt: string }[]
  balance: EmployeeBalance | null
  payrollAccess?: { read: boolean; manage: boolean }
  year: number
  today: string
}
