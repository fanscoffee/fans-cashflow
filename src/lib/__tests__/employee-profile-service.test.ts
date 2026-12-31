import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: vi.fn(), $executeRaw: vi.fn(),
  user: { findUnique: vi.fn() },
  employeeProfile: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
  employeeDay: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  employeeVacation: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  employeePayslip: { findMany: vi.fn() }, auditEvent: { create: vi.fn() },
  employeeScheduleBlock: { findFirst: vi.fn() },
} }))
import { prisma } from "@/lib/prisma"
import { changeEmployeeProfile, readEmployeeProfile } from "../employee-profile-service"

const profile = { id: "profile", userId: "employee", startDate: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-01T12:00:00Z") }
const day = { action: "DAY", date: "2026-02-01", schedule: "08:00–16:00", worked: true, holiday: false }

describe("employee profile persistence", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
    vi.mocked(prisma.$executeRaw).mockResolvedValue(1)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "employee", role: "EMPLOYEE", name: "Empleado", email: "worker@example.test" } as any)
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(profile as any)
    vi.mocked(prisma.employeeProfile.upsert).mockResolvedValue(profile as any)
    vi.mocked(prisma.employeeDay.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.employeeDay.findMany).mockResolvedValue([])
    vi.mocked(prisma.employeeDay.upsert).mockResolvedValue({ id: "day" } as any)
    vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([])
    vi.mocked(prisma.employeeVacation.create).mockResolvedValue({ id: "vacation" } as any)
    vi.mocked(prisma.employeePayslip.findMany).mockResolvedValue([])
    vi.mocked(prisma.employeeScheduleBlock.findFirst).mockResolvedValue(null)
  })

  it("returns an explicit unconfigured profile without guessing an employment date", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(null)
    expect(await readEmployeeProfile("employee", 2026)).toMatchObject({ profile: null, balance: null, days: [], payslips: [] })
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
  })
  it("reads a bounded year under a consistent snapshot without leaking payroll paths", async () => {
    const result = await readEmployeeProfile("employee", 2026)
    expect(result.balance?.annual).toBe(30)
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" })
    const args = vi.mocked(prisma.employeePayslip.findMany).mock.calls[0][0]
    expect(args?.where).toMatchObject({ profileId: "profile", year: 2026, withdrawnAt: null })
    expect(args?.select).not.toHaveProperty("storageKey")
  })
  it("requires a configured date before recording a work day", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(null)
    await expect(changeEmployeeProfile("employee", "manager", day)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
  it("calculates compensatory rest from the employee's saved workdays on every read", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-30T12:00:00Z"))
    try {
      const holiday = { id: "holiday", profileId: "profile", date: new Date("2026-05-01T00:00:00Z"), worked: true, holiday: true }
      vi.mocked(prisma.employeeDay.findMany).mockResolvedValue([holiday] as any)
      const result = await readEmployeeProfile("employee", 2026)
      expect(result.balance).toMatchObject({ vacationEarned: 15, holidayEarned: 1, earned: 16, annual: 31, available: 16 })
      expect(prisma.employeeDay.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { profileId: "profile", date: { gte: new Date("2026-01-01T00:00:00Z"), lt: new Date("2027-01-01T00:00:00Z") } },
      }))
      vi.mocked(prisma.employeeDay.findMany).mockResolvedValue([{ ...holiday, worked: false }] as any)
      expect((await readEmployeeProfile("employee", 2026)).balance).toMatchObject({ holidayEarned: 0, earned: 15, annual: 30 })
      expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
  })
  it("reads only this profile's history since 2026 for carryover but returns rows and payroll only for the selected year", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2027-01-31T12:00:00Z"))
    try {
      const oldDay = { id: "old-day", profileId: "profile", date: new Date("2026-05-01T00:00:00Z"), worked: true, holiday: true }
      const currentDay = { ...oldDay, id: "current-day", date: new Date("2027-01-06T00:00:00Z") }
      const pastLeave = { id: "past", startsOn: new Date("2026-08-01T00:00:00Z"), endsOn: new Date("2026-08-20T00:00:00Z") }
      const crossingLeave = { id: "crossing", startsOn: new Date("2026-12-30T00:00:00Z"), endsOn: new Date("2027-01-03T00:00:00Z") }
      const reservedLeave = { id: "reserved", startsOn: new Date("2027-07-01T00:00:00Z"), endsOn: new Date("2027-07-05T00:00:00Z") }
      vi.mocked(prisma.employeeDay.findMany).mockResolvedValue([oldDay, currentDay] as any)
      vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([pastLeave, crossingLeave, reservedLeave] as any)
      const result = await readEmployeeProfile("employee", 2027)
      expect(result.days).toEqual([currentDay])
      expect(result.vacations).toEqual([crossingLeave, reservedLeave])
      expect(result.balance).toMatchObject({ carryover: 9, carryoverAnnual: 9, earned: 12.5, taken: 3, reserved: 5, available: 4.5, annual: 40 })
      expect(prisma.employeeDay.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
        profileId: "profile", date: { gte: new Date("2026-01-01T00:00:00Z"), lt: new Date("2028-01-01T00:00:00Z") },
      } }))
      expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
        profileId: "profile", cancelledAt: null, startsOn: { lt: new Date("2028-01-01T00:00:00Z") }, endsOn: { gte: new Date("2026-01-01T00:00:00Z") },
      } }))
      expect(prisma.employeePayslip.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { profileId: "profile", year: 2027, withdrawnAt: null } }))
      expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
      expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
  })
  it("keeps years before the rollover baseline bounded to the requested year", async () => {
    await readEmployeeProfile("employee", 2025)
    expect(prisma.employeeDay.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      profileId: "profile", date: { gte: new Date("2025-01-01T00:00:00Z"), lt: new Date("2026-01-01T00:00:00Z") },
    } }))
  })
  it("does not query payroll metadata when the route denies HR access", async () => {
    const result = await readEmployeeProfile("employee", 2026, false)
    expect(result.payslips).toEqual([])
    expect(prisma.employeePayslip.findMany).not.toHaveBeenCalled()
  })
  it("locks, records a day and audits the actor without touching cash shifts", async () => {
    await changeEmployeeProfile("employee", "manager", day)
    expect(prisma.$executeRaw).toHaveBeenCalled()
    expect(prisma.employeeDay.upsert).toHaveBeenCalled()
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorId: "manager", recordId: "employee", action: "EMPLOYEE_DAY" }) }))
  })
  it("rejects stale updates instead of overwriting another manager", async () => {
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue({ ...profile, date: new Date("2026-02-01") } as any)
    await expect(changeEmployeeProfile("employee", "manager", day)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
  it("rejects days before employment and worked days in the future", async () => {
    await expect(changeEmployeeProfile("employee", "manager", { ...day, date: "2025-12-31" })).rejects.toMatchObject({ status: 400 })
    await expect(changeEmployeeProfile("employee", "manager", { ...day, date: "2199-12-31" })).rejects.toMatchObject({ status: 400 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
  it("does not record work during registered vacation", async () => {
    vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue({ id: "vacation" } as any)
    await expect(changeEmployeeProfile("employee", "manager", day)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
  it("prevents overlapping vacation periods", async () => {
    vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue({ id: "existing" } as any)
    await expect(changeEmployeeProfile("employee", "manager", { action: "VACATION", startsOn: "2026-06-01", endsOn: "2026-06-05" })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeVacation.create).not.toHaveBeenCalled()
  })
  it("prevents vacation over actual work and inverted periods", async () => {
    vi.mocked(prisma.employeeDay.findFirst).mockResolvedValue({ id: "worked" } as any)
    await expect(changeEmployeeProfile("employee", "manager", { action: "VACATION", startsOn: "2026-06-01", endsOn: "2026-06-05" })).rejects.toMatchObject({ status: 409 })
    await expect(changeEmployeeProfile("employee", "manager", { action: "VACATION", startsOn: "2026-06-05", endsOn: "2026-06-01" })).rejects.toMatchObject({ status: 400 })
  })
  it("cancels holidays logically and audits them", async () => {
    vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue({ id: "vacation" } as any)
    await changeEmployeeProfile("employee", "manager", { action: "CANCEL_VACATION", id: "vacation" })
    expect(prisma.employeeVacation.update).toHaveBeenCalledWith({ where: { id: "vacation" }, data: { cancelledAt: expect.any(Date) } })
    expect(prisma.auditEvent.create).toHaveBeenCalled()
  })
  it("does not move the hire date past already recorded days", async () => {
    vi.mocked(prisma.employeeDay.findFirst).mockResolvedValue({ id: "old-day" } as any)
    await expect(changeEmployeeProfile("employee", "manager", { action: "PROFILE", startDate: "2026-05-01", expectedUpdatedAt: profile.updatedAt.toISOString() })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
  })
  it("does not infer employee status for managers or missing users", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "manager", role: "PARTNER" } as any)
    await expect(readEmployeeProfile("manager", 2026)).rejects.toMatchObject({ status: 404 })
    await expect(changeEmployeeProfile("manager", "actor", day)).rejects.toMatchObject({ status: 404 })
  })
  it("does not move the hire date past published work blocks", async () => {
    vi.mocked(prisma.employeeScheduleBlock.findFirst).mockResolvedValue({ id: "planned-block" } as any)
    await expect(changeEmployeeProfile("employee", "manager", { action: "PROFILE", startDate: "2026-05-01", expectedUpdatedAt: profile.updatedAt.toISOString() })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
  })
  it.each(["BAKERY", "OBRADOR"])("supports the complete labor profile for %s with unchanged rules and auditing", async (role) => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "employee", role, name: "Persona Obrador", email: "baker@example.test" } as any)
    expect(await readEmployeeProfile("employee", 2026)).toMatchObject({ user: { id: "employee", name: "Persona Obrador" }, balance: { vacationAnnual: 30 } })
    await changeEmployeeProfile("employee", "manager", { action: "PROFILE", startDate: "2026-01-01", expectedUpdatedAt: profile.updatedAt.toISOString() })
    await changeEmployeeProfile("employee", "manager", { ...day, holiday: true })
    await changeEmployeeProfile("employee", "manager", { action: "VACATION", startsOn: "2026-08-01", endsOn: "2026-08-05" })
    expect(prisma.employeeProfile.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "employee" } }))
    expect(prisma.employeeDay.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ worked: true, holiday: true, profileId: "profile" }) }))
    expect(prisma.employeeVacation.create).toHaveBeenCalled()
    expect(prisma.auditEvent.create).toHaveBeenCalledTimes(3)
  })
  it("reports both effective scheduling teams with one profile, payroll list and vacation balance", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue({ ...profile, teams: ["COFFEE_SHOP", "BAKERY"] } as any)
    const result = await readEmployeeProfile("employee", 2026)
    expect(result.teams).toEqual(["COFFEE_SHOP", "BAKERY"])
    expect(result.profile?.id).toBe("profile")
    expect(result.balance?.vacationAnnual).toBe(30)
    expect(prisma.employeePayslip.findMany).toHaveBeenCalledOnce()
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledOnce()
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
  })
  it("changes scheduling teams under the shared employee lock and audits without editing the role or other labor fields", async () => {
    await changeEmployeeProfile("employee", "manager", {
      action: "TEAMS", teams: ["COFFEE_SHOP", "BAKERY"], expectedUpdatedAt: profile.updatedAt.toISOString(),
    })
    expect(prisma.employeeProfile.update).toHaveBeenCalledWith({ where: { id: "profile" }, data: { teams: ["COFFEE_SHOP", "BAKERY"] } })
    expect(prisma.employeeScheduleBlock.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
      profileId: "profile", date: { gte: expect.any(Date) }, week: { team: { notIn: ["COFFEE_SHOP", "BAKERY"] } },
    } }))
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      actorId: "manager", action: "EMPLOYEE_TEAMS", recordId: "employee", after: { before: ["COFFEE_SHOP"], teams: ["COFFEE_SHOP", "BAKERY"] },
    }) }))
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    expect(prisma.employeeVacation.create).not.toHaveBeenCalled()
  })
  it("requires the current profile version to change teams", async () => {
    await expect(changeEmployeeProfile("employee", "manager", { action: "TEAMS", teams: ["BAKERY"], expectedUpdatedAt: "2020-01-01T12:00:00.000Z" })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeProfile.update).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
  it("requires an employment profile before changing memberships rather than guessing an employment date", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(null)
    await expect(changeEmployeeProfile("employee", "manager", { action: "TEAMS", teams: ["BAKERY"], expectedUpdatedAt: profile.updatedAt.toISOString() })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeProfile.upsert).not.toHaveBeenCalled()
    expect(prisma.employeeProfile.update).not.toHaveBeenCalled()
  })
  it("refuses to remove a team with work published from today without deleting its blocks", async () => {
    vi.mocked(prisma.employeeScheduleBlock.findFirst).mockResolvedValue({ id: "future-block" } as any)
    await expect(changeEmployeeProfile("employee", "manager", { action: "TEAMS", teams: ["BAKERY"], expectedUpdatedAt: profile.updatedAt.toISOString() })).rejects.toMatchObject({ status: 409, message: expect.stringContaining("desde hoy") })
    expect(prisma.employeeProfile.update).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
  it.each([[], ["BAKERY", "BAKERY"], ["ADMIN"]].map((teams) => ({ teams })))("rejects malformed or empty team settings before opening a transaction: $teams", async ({ teams }) => {
    await expect(changeEmployeeProfile("employee", "manager", { action: "TEAMS", teams, expectedUpdatedAt: profile.updatedAt.toISOString() })).rejects.toHaveProperty("issues")
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})
