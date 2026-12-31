import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: vi.fn(), $executeRaw: vi.fn(), $queryRaw: vi.fn(),
  user: { findMany: vi.fn(), findUnique: vi.fn() },
  employeeProfile: { findMany: vi.fn(), findUnique: vi.fn() },
  employeeScheduleWeek: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  employeeScheduleBlock: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  employeeVacation: { findMany: vi.fn(), findFirst: vi.fn() },
  employeeDay: { findUnique: vi.fn(), upsert: vi.fn() },
  auditEvent: { create: vi.fn() },
} }))
import { prisma } from "@/lib/prisma"
import { confirmScheduleHoliday, publishEmployeeSchedule, readEmployeeSchedule } from "../employee-schedule-service"
import { employeeTeamUserWhere, employeeUserWhere } from "../employee-team-queries"

const manager = { id: "manager", role: "SOCIO" }
const worker = { id: "worker", role: "EMPLEADO" }
const profile = { id: "profile", userId: "worker", startDate: new Date("2026-01-01T00:00:00Z") }
const block = { userId: "worker", date: "2026-06-01", startsAt: 480, endsAt: 960 }
const input = { startsOn: "2026-06-01", expectedRevision: 0, holidayDates: ["2026-06-01"], blocks: [block] }
const week = { id: "week", team: "COFFEE_SHOP", startsOn: new Date("2026-06-01T00:00:00Z"), revision: 1, holidayDates: ["2026-06-01"], publishedAt: new Date("2026-05-30T12:00:00Z"), blocks: [{ ...block, id: "block", profileId: "profile", date: new Date("2026-06-01T00:00:00Z"), profile: { userId: "worker" } }] }
const confirmation = { startsOn: input.startsOn, expectedRevision: 1, userId: "worker", date: block.date }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
  vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "worker", role: "EMPLOYEE" } as any)
  vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "worker", name: "Persona", role: "EMPLOYEE", employeeProfile: profile }] as any)
  vi.mocked(prisma.employeeProfile.findMany).mockResolvedValue([profile] as any)
  vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue(profile as any)
  vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(null)
  vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([])
  vi.mocked(prisma.employeeScheduleBlock.findMany).mockResolvedValue([])
  vi.mocked(prisma.employeeScheduleWeek.create).mockResolvedValue(week as any)
  vi.mocked(prisma.employeeScheduleWeek.update).mockResolvedValue({ ...week, revision: 2 } as any)
  vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([])
  vi.mocked(prisma.employeeVacation.findFirst).mockResolvedValue(null)
  vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue(null)
  vi.mocked(prisma.employeeDay.upsert).mockResolvedValue({ id: "day", worked: true, holiday: true } as any)
})
describe("schedule publication and privacy", () => {
  it("reads only the employee's blocks, identity and absences at query level", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([week] as any)
    const result = await readEmployeeSchedule(worker, input.startsOn)
    expect(result.blocks[0]).toEqual({ id: "block", team: "COFFEE_SHOP", holiday: true, userId: "worker", date: block.date, startsAt: 480, endsAt: 960 })
    const profileFilter = { userId: "worker", user: employeeUserWhere() }
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: profileFilter } }) }) }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "worker", ...employeeUserWhere() } }))
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: profileFilter, cancelledAt: null }) }))
    expect(result).not.toHaveProperty("notes")
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })
  it("returns an explicit unpublished week without creating data", async () => {
    expect(await readEmployeeSchedule(manager, input.startsOn)).toMatchObject({ revision: 0, publishedAt: null, blocks: [] })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
  })
  it.each(["ADMIN", "SOCIO"])("scopes every schedule query to the selected employee for %s", async (role) => {
    await readEmployeeSchedule({ id: "manager", role }, input.startsOn, "worker")
    const profileFilter = { userId: "worker", user: employeeUserWhere(false) }
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "worker", ...employeeUserWhere(false) } }))
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: profileFilter } }) }) }))
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: profileFilter }) }))
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })
  it("allows a manager's read-only profile view to retrieve preserved historical blocks of a revoked employee", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([week] as any)
    expect((await readEmployeeSchedule(manager, input.startsOn, "worker")).blocks).toHaveLength(1)
    expect(vi.mocked(prisma.user.findMany).mock.calls[0][0]?.where).not.toHaveProperty("authVersion")
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
  })
  it("does not allow a worker to switch the personal schedule to a colleague at service level", async () => {
    await expect(readEmployeeSchedule(worker, input.startsOn, "colleague")).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("keeps the active-account and ownership filters for an explicitly selected self schedule", async () => {
    await readEmployeeSchedule(worker, input.startsOn, "worker")
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "worker", ...employeeUserWhere() } }))
  })
  it("reports a missing selected employee rather than returning an unscoped calendar", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([])
    await expect(readEmployeeSchedule(manager, input.startsOn, "missing")).rejects.toMatchObject({ status: 404 })
  })
  it.each(["GESTORIA", ""])("denies reads for unsupported role %s", async (role) => {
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
    expect(prisma.employeeScheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { weekId: "week", profile: { userId: { in: ["worker"] } } } })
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
  it("filters revoked accounts from the manager's roster, blocks and vacation indicators at query level", async () => {
    await readEmployeeSchedule(manager, input.startsOn)
    const active = employeeTeamUserWhere("COFFEE_SHOP")
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: active }))
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: { user: active } } }) }),
    }))
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: { user: active } }) }))
  })
  it("rejects an inactive employee submitted from a stale or forged roster before any schedule write", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([])
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("inactivo") })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
    expect(prisma.employeeScheduleBlock.createMany).not.toHaveBeenCalled()
  })
  it("locks account rows before checking active access so revocation cannot race publication", async () => {
    await publishEmployeeSchedule(manager, input)
    expect(prisma.$queryRaw).toHaveBeenCalled()
    const query = vi.mocked(prisma.$queryRaw).mock.calls[0][0] as { sql: string; values: unknown[] }
    expect(query.sql).toContain('ORDER BY "id" FOR SHARE')
    expect(query.values).toEqual(["worker"])
    expect(vi.mocked(prisma.$queryRaw).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(prisma.user.findMany).mock.invocationCallOrder[0])
    expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { ...employeeTeamUserWhere("COFFEE_SHOP"), id: { in: ["worker"] } }, select: { id: true } })
  })
  it("preserves hidden blocks belonging to inactive accounts when publishing the active roster", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue({
      ...week, blocks: [...week.blocks, { ...week.blocks[0], id: "old-block", profileId: "inactive-profile", profile: { userId: "inactive-worker" } }],
    } as any)
    await publishEmployeeSchedule(manager, { ...input, expectedRevision: 1 })
    expect(prisma.employeeScheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { weekId: "week", profile: { userId: { in: ["worker"] } } } })
    expect(prisma.employeeScheduleBlock.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ profileId: "profile" })] })
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ before: expect.objectContaining({ blocks: expect.arrayContaining([expect.objectContaining({ id: "old-block" })]) }) }),
    }))
  })
  it("accepts active and reactivated accounts using a nonnegative access version", async () => {
    await publishEmployeeSchedule(manager, input)
    const filter = vi.mocked(prisma.user.findMany).mock.calls[0][0]?.where?.authVersion
    expect(filter).toEqual({ gte: 0 })
    expect((await readEmployeeSchedule(manager, input.startsOn)).employees).toEqual([{ id: "worker", name: "Persona", startDate: "2026-01-01", teams: ["COFFEE_SHOP"] }])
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
  it("does not confirm attendance for a revoked account even if an old published block exists", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([])
    await expect(confirmScheduleHoliday(manager, confirmation)).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
})

describe("independent Cafetería and Obrador schedules", () => {
  const baker = { id: "worker", role: "OBRADOR" }
  const bakeryInput = { ...input, team: "BAKERY" }
  const bakeryWhere = { team_startsOn: { team: "BAKERY", startsOn: week.startsOn } }

  it.each(["BAKERY", "OBRADOR"])("reads only the %s owner's bakery blocks, identity and absences at query level", async (role) => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "worker", name: "Persona", role: "BAKERY", employeeProfile: profile }] as any)
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([{ ...week, team: "BAKERY" }] as any)
    const result = await readEmployeeSchedule({ ...baker, role }, input.startsOn)
    const account = employeeUserWhere()
    expect(result).toMatchObject({ combined: true, revision: 1, blocks: [expect.objectContaining({ team: "BAKERY" })] })
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: { userId: "worker", user: account } } }) }),
    }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ...account, id: "worker" } }))
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: { userId: "worker", user: account } }) }))
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })

  it("allows managers to select only active bakery users while preserving the coffee default", async () => {
    await readEmployeeSchedule(manager, input.startsOn, undefined, "BAKERY")
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({ where: bakeryWhere }))
    expect(prisma.user.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: employeeTeamUserWhere("BAKERY") }))
    expect(prisma.employeeVacation.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ profile: { user: employeeTeamUserWhere("BAKERY") } }) }))
    await readEmployeeSchedule(manager, input.startsOn)
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { team_startsOn: { team: "COFFEE_SHOP", startsOn: week.startsOn } },
    }))
  })

  it("resolves a manager's individual bakery profile without limiting the personal schedule to a UI team", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "worker", name: "Persona", role: "BAKERY", employeeProfile: profile }] as any)
    await readEmployeeSchedule(manager, input.startsOn, "worker")
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ startsOn: week.startsOn }) }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "worker", ...employeeUserWhere(false) } }))
    expect(vi.mocked(prisma.user.findMany).mock.calls[0][0]?.where).not.toHaveProperty("authVersion")
  })

  it("rejects foreign users and forged team selectors before querying weekly records", async () => {
    await expect(readEmployeeSchedule(baker, input.startsOn, "colleague")).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([{ id: "worker", role: "BAKERY", employeeProfile: profile }] as any)
    await expect(readEmployeeSchedule(baker, input.startsOn, undefined, "COFFEE_SHOP")).rejects.toMatchObject({ status: 403 })
    await expect(readEmployeeSchedule(worker, input.startsOn, undefined, "BAKERY")).rejects.toMatchObject({ status: 403 })
    expect(prisma.employeeScheduleWeek.findUnique).not.toHaveBeenCalled()
    expect(prisma.employeeScheduleWeek.findMany).not.toHaveBeenCalled()
  })

  it("rejects a mismatched manager target/team and unsupported targets rather than showing the whole team", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([{ id: "worker", role: "BAKERY", employeeProfile: profile }] as any).mockResolvedValueOnce([])
    await expect(readEmployeeSchedule(manager, input.startsOn, "worker", "COFFEE_SHOP")).rejects.toMatchObject({ status: 403 })
    await expect(readEmployeeSchedule(manager, input.startsOn, "admin")).rejects.toMatchObject({ status: 404 })
    expect(prisma.employeeScheduleWeek.findUnique).not.toHaveBeenCalled()
  })

  it.each(["BAKERY", "OBRADOR"])("never grants %s publication or attendance rights", async (role) => {
    await expect(publishEmployeeSchedule({ ...baker, role }, bakeryInput)).rejects.toMatchObject({ status: 403 })
    await expect(confirmScheduleHoliday({ ...baker, role }, { ...confirmation, team: "BAKERY" })).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("creates a bakery week with its own lock, holidays and revision, without replacing the coffee week", async () => {
    await publishEmployeeSchedule(manager, bakeryInput)
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: bakeryWhere }))
    expect(prisma.employeeScheduleWeek.create).toHaveBeenCalledWith({ data: expect.objectContaining({ team: "BAKERY", startsOn: week.startsOn, revision: 1, holidayDates: input.holidayDates }) })
    expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { ...employeeTeamUserWhere("BAKERY"), id: { in: ["worker"] } }, select: { id: true } })
    const lock = vi.mocked(prisma.$executeRaw).mock.calls[0][0] as { values: unknown[] }
    expect(lock.values).toEqual(["BAKERY:2026-06-01"])
    expect(prisma.employeeScheduleWeek.update).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ after: expect.objectContaining({ team: "BAKERY" }) }) }))
  })

  it("keeps revisions and holiday dates independent for the same Monday", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockImplementation((args) => Promise.resolve(
      args.where.team_startsOn?.team === "COFFEE_SHOP" ? week : { ...week, id: "bakery-week", revision: 4, holidayDates: [] }
    ) as any)
    expect(await readEmployeeSchedule(manager, input.startsOn)).toMatchObject({ team: "COFFEE_SHOP", revision: 1, holidayDates: ["2026-06-01"] })
    expect(await readEmployeeSchedule(manager, input.startsOn, undefined, "BAKERY")).toMatchObject({ team: "BAKERY", revision: 4, holidayDates: [] })
    await expect(publishEmployeeSchedule(manager, { ...bakeryInput, expectedRevision: 1 })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
  })

  it.each(["BAKERY", "COFFEE_SHOP"] as const)("rejects an active person from the wrong team when publishing %s", async (team) => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([])
    await expect(publishEmployeeSchedule(manager, { ...input, team })).rejects.toMatchObject({ status: 409, message: expect.stringContaining("otro equipo") })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
  })

  it("retains inactive bakery blocks while only replacing the selected bakery week's active roster", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue({ ...week, id: "bakery-week" } as any)
    vi.mocked(prisma.employeeScheduleWeek.update).mockResolvedValue({ ...week, id: "bakery-week", revision: 2 } as any)
    await publishEmployeeSchedule(manager, { ...bakeryInput, expectedRevision: 1 })
    expect(prisma.employeeScheduleWeek.update).toHaveBeenCalledWith({ where: { id: "bakery-week" }, data: expect.objectContaining({ revision: 2 }) })
    expect(prisma.employeeScheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { weekId: "bakery-week", profile: { userId: { in: ["worker"] } } } })
    expect(prisma.employeeScheduleBlock.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ weekId: "bakery-week" })] })
  })

  it("confirms bakery attendance against only the published bakery week and remains idempotent", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "worker", role: "BAKERY" } as any)
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    expect(await confirmScheduleHoliday(manager, { ...confirmation, team: "BAKERY" })).toEqual({ ok: true, alreadyConfirmed: false })
    expect(prisma.employeeScheduleWeek.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: bakeryWhere }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ...employeeTeamUserWhere("BAKERY"), id: { in: ["worker"] } } }))
    expect(prisma.employeeDay.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { worked: true, holiday: true } }))
    vi.mocked(prisma.employeeDay.upsert).mockClear()
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue({ worked: true, holiday: true } as any)
    expect(await confirmScheduleHoliday(manager, { ...confirmation, team: "BAKERY" })).toEqual({ ok: true, alreadyConfirmed: true })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })

  it("rejects an inactive/foreign bakery attendee even when a historical block is present", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    vi.mocked(prisma.user.findMany).mockResolvedValue([])
    await expect(confirmScheduleHoliday(manager, { ...confirmation, team: "BAKERY" })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })
})

describe("shared employees across both teams", () => {
  const sharedUser = { id: "worker", name: "Persona compartida", role: "EMPLOYEE", employeeProfile: { ...profile, teams: ["COFFEE_SHOP", "BAKERY"] } }
  const bakeryWeek = { ...week, id: "bakery-week", team: "BAKERY", revision: 5, holidayDates: [], blocks: [
    { ...week.blocks[0], id: "bakery-block", startsAt: 1020, endsAt: 1200 },
  ] }
  beforeEach(() => vi.mocked(prisma.user.findMany).mockResolvedValue([sharedUser] as any))

  it("combines only the selected person's published blocks with team labels and separate revisions", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([week, bakeryWeek] as any)
    const result = await readEmployeeSchedule(worker, input.startsOn)
    expect(result).toMatchObject({
      combined: true, employees: [{ id: "worker", teams: ["COFFEE_SHOP", "BAKERY"] }],
      blocks: [{ team: "COFFEE_SHOP", startsAt: 480, holiday: true }, { team: "BAKERY", startsAt: 1020, holiday: false }],
      weeks: [{ team: "COFFEE_SHOP", revision: 1 }, { team: "BAKERY", revision: 5 }],
      referenceBlocks: [],
    })
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { startsOn: week.startsOn, OR: [
        { team: { in: ["COFFEE_SHOP", "BAKERY"] } },
        { blocks: { some: { profile: { userId: "worker", user: employeeUserWhere() } } } },
      ] },
      select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: { userId: "worker", user: employeeUserWhere() } } }) }),
    }))
    expect(prisma.employeeScheduleBlock.findMany).not.toHaveBeenCalled()
    expect(prisma.employeeVacation.findMany).toHaveBeenCalledOnce()
  })

  it("allows a shared employee to select their other team without granting access to coworkers", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([bakeryWeek] as any)
    const result = await readEmployeeSchedule(worker, input.startsOn, "worker", "BAKERY")
    expect(result).toMatchObject({ team: "BAKERY", combined: false, blocks: [{ team: "BAKERY" }] })
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { startsOn: week.startsOn, team: "BAKERY" },
      select: expect.objectContaining({ blocks: expect.objectContaining({ where: { profile: { userId: "worker", user: employeeUserWhere() } } }) }),
    }))
  })

  it("returns read-only references from the other team only for people in the selected active roster", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    vi.mocked(prisma.employeeScheduleBlock.findMany).mockResolvedValue([{ ...bakeryWeek.blocks[0], week: { team: "BAKERY" } }] as any)
    const result = await readEmployeeSchedule(manager, input.startsOn, undefined, "COFFEE_SHOP")
    expect(result.blocks).toHaveLength(1)
    expect(result.referenceBlocks).toEqual([{ id: "bakery-block", userId: "worker", team: "BAKERY", date: block.date, startsAt: 1020, endsAt: 1200 }])
    expect(prisma.employeeScheduleBlock.findMany).toHaveBeenCalledWith({
      where: {
        week: { startsOn: week.startsOn, team: { not: "COFFEE_SHOP" } },
        date: { gte: week.startsOn, lte: new Date("2026-06-07T00:00:00Z") },
        profile: { userId: { in: ["worker"] }, user: employeeUserWhere() },
      },
      select: { id: true, date: true, startsAt: true, endsAt: true, profile: { select: { userId: true } }, week: { select: { team: true } } },
      orderBy: [{ date: "asc" }, { startsAt: "asc" }],
    })
    expect(result).not.toHaveProperty("email")
    expect(result).not.toHaveProperty("notes")
  })

  it.each(["COFFEE_SHOP", "BAKERY"] as const)("rejects an overlap with the other team when publishing %s, before any write", async (team) => {
    vi.mocked(prisma.employeeScheduleBlock.findMany).mockResolvedValue([week.blocks[0]] as any)
    await expect(publishEmployeeSchedule(manager, { ...input, team })).rejects.toMatchObject({ status: 409, message: expect.stringContaining("otro equipo") })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
    expect(prisma.employeeScheduleBlock.deleteMany).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    expect(vi.mocked(prisma.$executeRaw).mock.invocationCallOrder[1]).toBeLessThan(vi.mocked(prisma.employeeScheduleBlock.findMany).mock.invocationCallOrder[0])
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "ReadCommitted", timeout: 15000 })
  })

  it("accepts adjacent shifts in different teams without copying foreign blocks into the publication", async () => {
    vi.mocked(prisma.employeeScheduleBlock.findMany).mockResolvedValue([{ ...week.blocks[0], startsAt: 960, endsAt: 1200 }] as any)
    expect(await publishEmployeeSchedule(manager, input)).toMatchObject({ revision: 1 })
    expect(prisma.employeeScheduleBlock.createMany).toHaveBeenCalledWith({ data: [
      { weekId: "week", profileId: "profile", date: week.startsOn, startsAt: 480, endsAt: 960 },
    ] })
    expect(prisma.employeeScheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { weekId: "week", profile: { userId: { in: ["worker"] } } } })
  })

  it("blocks vacations in either team using the same profile, without creating extra balances", async () => {
    vi.mocked(prisma.employeeVacation.findMany).mockResolvedValue([{ profileId: "profile", startsOn: week.startsOn, endsOn: week.startsOn }] as any)
    await expect(publishEmployeeSchedule(manager, input)).rejects.toMatchObject({ status: 409 })
    await expect(publishEmployeeSchedule(manager, { ...input, team: "BAKERY" })).rejects.toMatchObject({ status: 409 })
    expect(prisma.employeeScheduleWeek.create).not.toHaveBeenCalled()
    expect(prisma.employeeDay.upsert).not.toHaveBeenCalled()
  })

  it("keeps a historical other-team shift visible in the personal schedule after membership changes", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ ...sharedUser, employeeProfile: { ...profile, teams: ["COFFEE_SHOP"] } }] as any)
    vi.mocked(prisma.employeeScheduleWeek.findMany).mockResolvedValue([bakeryWeek] as any)
    expect((await readEmployeeSchedule(manager, input.startsOn, "worker")).blocks).toMatchObject([{ team: "BAKERY" }])
    expect(prisma.employeeScheduleWeek.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ OR: [{ team: { in: ["COFFEE_SHOP"] } }, { blocks: { some: { profile: { userId: "worker", user: employeeUserWhere(false) } } } }] }),
    }))
  })

  it("confirms one shared person's holiday only once even if both teams have holiday blocks", async () => {
    vi.mocked(prisma.employeeScheduleWeek.findUnique).mockResolvedValue(week as any)
    expect(await confirmScheduleHoliday(manager, confirmation)).toEqual({ ok: true, alreadyConfirmed: false })
    vi.mocked(prisma.employeeDay.findUnique).mockResolvedValue({ id: "day", worked: true, holiday: true } as any)
    expect(await confirmScheduleHoliday(manager, { ...confirmation, team: "BAKERY" })).toEqual({ ok: true, alreadyConfirmed: true })
    expect(prisma.employeeDay.upsert).toHaveBeenCalledOnce()
    expect(prisma.auditEvent.create).toHaveBeenCalledOnce()
  })
})
