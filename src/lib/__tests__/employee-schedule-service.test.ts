import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: vi.fn(), $executeRaw: vi.fn(),
  user: { findMany: vi.fn(), findUnique: vi.fn() },
  employeeProfile: { findMany: vi.fn(), findUnique: vi.fn() },
  employeeScheduleWeek: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  employeeScheduleBlock: { deleteMany: vi.fn(), createMany: vi.fn() },
  employeeVacation: { findMany: vi.fn(), findFirst: vi.fn() },
  employeeDay: { findUnique: vi.fn(), upsert: vi.fn() },
  auditEvent: { create: vi.fn() },
} }))
import { prisma } from "@/lib/prisma"
import { confirmScheduleHoliday, publishEmployeeSchedule, readEmployeeSchedule } from "../employee-schedule-service"

const manager = { id: "manager", role: "SOCIO" }
const worker = { id: "worker", role: "EMPLEADO" }
const profile = { id: "profile", userId: "worker", startDate: new Date("2026-01-01T00:00:00Z") }
const block = { userId: "worker", date: "2026-06-01", startsAt: 480, endsAt: 960 }
const input = { startsOn: "2026-06-01", expectedRevision: 0, holidayDates: ["2026-06-01"], blocks: [block] }
const week = { id: "week", startsOn: new Date("2026-06-01T00:00:00Z"), revision: 1, holidayDates: ["2026-06-01"], publishedAt: new Date("2026-05-30T12:00:00Z"), blocks: [{ ...block, id: "block", profileId: "profile", date: new Date("2026-06-01T00:00:00Z"), profile: { userId: "worker" } }] }
const confirmation = { startsOn: input.startsOn, expectedRevision: 1, userId: "worker", date: block.date }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
  vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "worker", role: "EMPLOYEE" } as any)
  vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "worker", name: "Persona", employeeProfile: profile }] as any)
  vi.mocked(prisma.employeeProfile.findMany).mockResolvedValue([profile] as any)
  vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(profile as any)
  vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(null)
  vi.mocked(prisma.employeeScheduleWeek.create).mockResolvedValue(week as any)
  vi.mocked(prisma.employeeScheduleWeek.update).mockResolvedValue({ ...week, revision: 2 } as any)
  vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([])
  vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue(null)
  vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue(null)
  vi.mocked(prisma.employeeDay.upsert).mockResolvedValue({ id: "day", worked: true, holiday: true } as any)
})
describe("schedule publication and privacy", () => {
  it("reads only the employee's blocks, identity and absences at query level", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    const result = await readEmployeeSchedule(worker, input.startsOn)
    expect(result.blocks[0]).toEqual({ id: "block", userId: "worker", date: block.date, startsAt: 480, endsAt: 960 })
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: { userId: "worker" } } }) }) }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "worker", role: "EMPLOYEE" } }))
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: { userId: "worker" }, cancelledAt: null }) }))
    expect(result).not.toHaveProperty("notes")
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })
  it("returns an explicit unpublished week without creating data", async () => {
    expect(await readEmployeeSchedule(manager, input.startsOn)).toMatchObject({ revision: 0, publishedAt: null, blocks: [] })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
  })
  it.each(["BAKERY", "GESTORIA", ""])("denies reads for unsupported role %s", async (role) => {
    await expect(readEmployeeSchedule({ id: "x", role }, input.startsOn)).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("denies every publication and attendance mutation by an employee", async () => {
    await expect(publishEmployeeSchedule(worker, input)).rejects.toMatchObject({ status: 403 })
    await expect(confirmScheduleHoliday(worker, confirmation)).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("publishes atomically after week and employee locks, without marking attendance", async () => {
    expect(await publishEmployeeSchedule(manager, input)).toMatchObject({ revision: 1 })
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2)
    expect(prisma.employeeScheduleBlock.createMany).toHaveBeenCalledWith({ data: [{ weekId: "week", profileId: "profile", date: new Date(`${block.date}T00:00:00Z`), startsAt: 480, endsAt: 960 }] })
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorId: "manager", action: "EMPLOYEE_SCHEDULE_PUBLISHED" }) }))
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    expect(vi.mocked(prisma.$executeRaw).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(prisma.employeeScheduleWeek.findUnique).mock.invocationCallOrder[0])
    expect(vi.mocked(prisma.employeeScheduleWeek.create).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(prisma.employeeScheduleBlock.createMany).mock.invocationCallOrder[0])
  })
  it("rejects stale revisions and duplicate initial publication before replacing blocks", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
  })
  it("replaces a revised week and audits the previous version, including removal of every block", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    expect(await publishEmployeeSchedule(manager, { ...input, expectedRevision: 1, blocks: [] })).toMatchObject({ revision: 2 })
    expect(prisma.employeeScheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { weekId: "week" } })
    expect(prisma.employeeScheduleBlock.createMany).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ before: expect.objectContaining({ revision: 1 }) }) }))
  })
  it("rejects missing profiles and dates before hire", async () => {
    vi.mocked(prisma.employeeProfile.findMany).mockResolvedValue([])
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 400 })
    vi.mocked(prisma.employeeProfile.findMany).mockResolvedValue([{ ...profile, startDate: new Date("2026-06-02T00:00:00Z") }] as any)
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 400 })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
  })
  it("rejects vacation conflicts under the same employee lock as vacation writes", async () => {
    vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([{ profileId: "profile", startsOn: new Date("2026-06-01T00:00:00Z"), endsOn: new Date("2026-06-03T00:00:00Z") }] as any)
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
  })
  it("rejects overlaps and invalid weeks before accessing the database", async () => {
    await expect(publishEmployeeSchedule(manager, { ...input, blocks: [block, block] })).rejects.toHaveProperty("issues")
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})
describe("explicit worked holiday confirmation", () => {
  beforeEach(() => vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any))
  it("creates attendance only after confirmation and preserves existing schedule/notes on correction", async () => {
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue({ id: "day", worked: false, holiday: true, notes: "Nota existente", schedule: "09:00–13:00" } as any)
    expect(await confirmScheduleHoliday(manager, confirmation)).toEqual({ ok: true, alreadyConfirmed: false })
    expect(prisma.employeeDay.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { worked: true, holiday: true }, create: expect.objectContaining({ schedule: "08:00–16:00" }) }))
    expect(prisma.auditEvent.create).toHaveBeenCalled()
  })
  it("is idempotent and grants only one day for multiple blocks", async () => {
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue({ worked: true, holiday: true } as any)
    expect(await confirmScheduleHoliday(manager, confirmation)).toEqual({ ok: true, alreadyConfirmed: true })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
  it("never confirms future attendance", async () => {
    await expect(confirmScheduleHoliday(manager, { ...confirmation, date: "2199-01-01" })).rejects.toMatchObject({ status: 400 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("requires the published revision and a real holiday block", async () => {
    await expect(confirmScheduleHoliday(manager, { ...confirmation, expectedRevision: 2 })).rejects.toMatchObject({ status: 409 })
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue({ ...week, holidayDates: [] } as any)
    await expect(confirmScheduleHoliday(manager, confirmation)).rejects.toMatchObject({ status: 400 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
  it("rejects confirming work during vacation", async () => {
    vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue({ id: "vacation" } as any)
    await expect(confirmScheduleHoliday(manager, confirmation)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
})
