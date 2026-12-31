import { beforeEach, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: vi.fn() } }))
import { prisma } from "@/lib/prisma"
import { publishEmployeeSchedule } from "../employee-schedule-service"

beforeEach(() => vi.resetAllMocks())

it("serializes two team publications for one shared person and rejects the second overlap (simulated locks, not PostgreSQL)", async () => {
  const locks = new Map<string, Promise<void>>()
  const weeks = new Map<string, any>()
  const blocks: any[] = []
  const events: string[] = []
  const person = { id: "shared", role: "EMPLOYEE" }
  const profile = { id: "profile", userId: person.id, startDate: new Date("2020-01-01T00:00:00Z") }
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
    const releases: (() => void)[] = []
    const tx = {
      $executeRaw: async (query: { sql: string; values: string[] }) => {
        const key = `${query.sql.includes("6432104") ? "person" : "week"}:${query.values[0]}`
        const previous = locks.get(key) ?? Promise.resolve()
        let release!: () => void
        const next = new Promise<void>((done) => { release = done })
        locks.set(key, previous.then(() => next))
        await previous
        releases.push(release); events.push(`locked:${key}`)
        return 1
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      user: { findMany: vi.fn().mockResolvedValue([person]) },
      employeeProfile: { findMany: vi.fn().mockResolvedValue([profile]) },
      employeeVacation: { findMany: vi.fn().mockResolvedValue([]) },
      employeeScheduleWeek: {
        findUnique: async ({ where }: any) => weeks.get(where.team_startsOn.team) ?? null,
        create: async ({ data }: any) => { const week = { id: data.team, ...data }; weeks.set(data.team, week); return week },
      },
      employeeScheduleBlock: {
        findMany: async ({ where }: any) => {
          events.push(`checked-other:${where.week.team.not}`)
          return blocks.filter((block) => block.weekId !== where.week.team.not).map((block) => ({ ...block, profile: { userId: person.id } }))
        },
        deleteMany: async () => ({ count: 0 }),
        createMany: async ({ data }: any) => { blocks.push(...data); return { count: data.length } },
      },
      auditEvent: { create: vi.fn().mockResolvedValue({}) },
    }
    try { return await callback(tx) } finally { releases.reverse().forEach((release) => release()) }
  })
  const input = {
    startsOn: "2026-06-01", expectedRevision: 0, holidayDates: [],
    blocks: [{ userId: person.id, date: "2026-06-01", startsAt: 480, endsAt: 960 }],
  }
  const outcomes = await Promise.allSettled([
    publishEmployeeSchedule({ id: "manager-a", role: "ADMIN" }, { ...input, team: "COFFEE_SHOP" }),
    publishEmployeeSchedule({ id: "manager-b", role: "PARTNER" }, { ...input, team: "BAKERY" }),
  ])
  expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1)
  expect(outcomes.find((result) => result.status === "rejected")).toMatchObject({ reason: { status: 409 } })
  expect(weeks.size).toBe(1)
  expect(blocks).toHaveLength(1)
  expect(events.filter((event) => event === "locked:person:shared")).toHaveLength(2)
  expect(events.filter((event) => event.startsWith("checked-other:"))).toHaveLength(2)
})
