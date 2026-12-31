import { z } from "zod"
import { employeeDateSchema } from "@/lib/employee-profile"
import { employeeTeamSchema, type EmployeeTeam } from "@/lib/employee-team"

export function scheduleAddDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function scheduleMonday(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return scheduleAddDays(date, -(day + 6) % 7)
}

export const scheduleWeekSchema = employeeDateSchema.refine((value) =>
  employeeDateSchema.safeParse(value).success && scheduleMonday(value) === value && employeeDateSchema.safeParse(scheduleAddDays(value, 6)).success,
  "Selecciona el lunes de una semana válida",
)
export const scheduleUserIdSchema = z.string().trim().min(1).max(100)

export const scheduleBlockSchema = z.object({
  userId: z.string().min(1).max(100),
  date: employeeDateSchema,
  startsAt: z.number().int().min(0).max(1439),
  endsAt: z.number().int().min(1).max(1440),
}).refine((value) => value.endsAt > value.startsAt, "La hora de salida debe ser posterior a la entrada")

export const publishScheduleSchema = z.object({
  team: employeeTeamSchema.default("COFFEE_SHOP"),
  startsOn: scheduleWeekSchema,
  expectedRevision: z.number().int().nonnegative(),
  holidayDates: z.array(employeeDateSchema).max(7).default([]),
  blocks: z.array(scheduleBlockSchema).max(500),
}).superRefine((value, ctx) => {
  if (!scheduleWeekSchema.safeParse(value.startsOn).success) return
  const end = scheduleAddDays(value.startsOn, 6)
  const inWeek = (date: string) => date >= value.startsOn && date <= end
  if (value.holidayDates.some((date) => !inWeek(date)) || value.blocks.some((block) => !inWeek(block.date))) {
    ctx.addIssue({ code: "custom", message: "Todas las fechas deben pertenecer a la semana" })
  }
  const sorted = [...value.blocks].sort((a, b) => a.userId.localeCompare(b.userId) || a.date.localeCompare(b.date) || a.startsAt - b.startsAt)
  if (sorted.some((block, index) => {
    const previous = sorted[index - 1]
    return previous && previous.userId === block.userId && previous.date === block.date && previous.endsAt > block.startsAt
  })) ctx.addIssue({ code: "custom", message: "Una persona no puede tener bloques de trabajo solapados" })
})

export const confirmScheduleHolidaySchema = z.object({
  team: employeeTeamSchema.default("COFFEE_SHOP"),
  startsOn: scheduleWeekSchema,
  expectedRevision: z.number().int().positive(),
  userId: z.string().min(1).max(100),
  date: employeeDateSchema,
})

export type ScheduleBlock = z.infer<typeof scheduleBlockSchema> & { id: string; team?: EmployeeTeam; holiday?: boolean }
export function scheduleBlocksOverlap(a: Pick<ScheduleBlock, "userId" | "date" | "startsAt" | "endsAt">, b: Pick<ScheduleBlock, "userId" | "date" | "startsAt" | "endsAt">) {
  return a.userId === b.userId && a.date === b.date && a.startsAt < b.endsAt && b.startsAt < a.endsAt
}
export const scheduleOpeningMinute = 6 * 60 + 30
export const scheduleClosingMinute = 21 * 60 + 30
export const scheduleResizeStep = 15
export type ScheduleResizeEdge = "start" | "end"

// Ajuste local del calendario: conserva el otro borde y no invade otro turno
// de la misma persona. Los horarios históricos fuera de franja no se recortan.
export function resizeScheduleBlock(block: ScheduleBlock, edge: ScheduleResizeEdge, delta: number, blocks: ScheduleBlock[]) {
  if (!Number.isFinite(delta)) return block
  const shift = Math.round(delta / scheduleResizeStep) * scheduleResizeStep
  const others = blocks.filter((other) => other.id !== block.id && other.userId === block.userId && other.date === block.date)
  const lower = Math.max(Math.min(scheduleOpeningMinute, block.startsAt), ...others.filter((other) => other.endsAt <= block.startsAt).map((other) => other.endsAt))
  const upper = Math.min(Math.max(scheduleClosingMinute, block.endsAt), ...others.filter((other) => other.startsAt >= block.endsAt).map((other) => other.startsAt))
  const minimum = Math.min(scheduleResizeStep, block.endsAt - block.startsAt)
  return edge === "start"
    ? { ...block, startsAt: Math.max(lower, Math.min(block.endsAt - minimum, block.startsAt + shift)) }
    : { ...block, endsAt: Math.min(upper, Math.max(block.startsAt + minimum, block.endsAt + shift)) }
}

export interface EmployeeSchedulePayload {
  team?: EmployeeTeam
  combined?: boolean
  weeks?: { team: EmployeeTeam; revision: number; publishedAt: string }[]
  startsOn: string
  revision: number
  publishedAt: string | null
  holidayDates: string[]
  employees: { id: string; name: string | null; startDate: string | null; teams?: EmployeeTeam[] }[]
  blocks: ScheduleBlock[]
  referenceBlocks?: ScheduleBlock[]
  vacations: { userId: string; startsOn: string; endsOn: string }[]
}

export function scheduleTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

export function scheduleMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match ? Number(match[1]) * 60 + Number(match[2]) : value === "24:00" ? 1440 : NaN
}

export function scheduleCoverage(blocks: ScheduleBlock[], date: string, from: number, to: number) {
  return blocks.filter((block) => block.date === date && block.startsAt < to && block.endsAt > from)
}

export function scheduleSegments(blocks: ScheduleBlock[], date: string, from: number, to: number) {
  const day = blocks.filter((block) => block.date === date)
  const boundaries = [...new Set([from, to, ...day.flatMap((block) => [block.startsAt, block.endsAt])])]
    .filter((point) => point >= from && point <= to).sort((a, b) => a - b)
  return boundaries.slice(0, -1).map((startsAt, index) => ({
    startsAt, endsAt: boundaries[index + 1],
    userIds: [...new Set(scheduleCoverage(day, date, startsAt, boundaries[index + 1]).map((block) => block.userId))],
  }))
}

// Distribuye simultáneos en columnas; también separa bloques parcialmente solapados.
export function scheduleLanes(blocks: ScheduleBlock[]) {
  const sorted = [...blocks].sort((a, b) => a.startsAt - b.startsAt || a.endsAt - b.endsAt)
  const groups: { block: ScheduleBlock; lane: number; columns: number }[][] = []
  let end = -1
  let lanes: number[] = []
  for (const block of sorted) {
    if (block.startsAt >= end) { groups.push([]); lanes = []; end = block.endsAt }
    let lane = lanes.findIndex((until) => until <= block.startsAt)
    if (lane < 0) lane = lanes.length
    lanes[lane] = block.endsAt
    end = Math.max(end, block.endsAt)
    const group = groups[groups.length - 1]
    group.push({ block, lane, columns: 1 })
    for (const item of group) item.columns = lanes.length
  }
  return groups.flat()
}
