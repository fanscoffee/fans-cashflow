import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/employee-schedule-service", () => ({ readEmployeeSchedule: vi.fn(), publishEmployeeSchedule: vi.fn(), confirmScheduleHoliday: vi.fn() }))
import { auth } from "@/lib/auth"
import { Prisma } from "@/generated/prisma/client"
import { EmployeeProfileError } from "@/lib/employee-profile-service"
import { readEmployeeSchedule, publishEmployeeSchedule, confirmScheduleHoliday } from "@/lib/employee-schedule-service"
import { GET, POST, PUT } from "../route"

const request = (method = "GET", body?: unknown, week = "2026-06-01") => new Request(`http://localhost/api/empleados/horarios?week=${week}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }) as NextRequest
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(auth).mockResolvedValue({ user: { id: "worker", role: "EMPLEADO" } } as any)
  vi.mocked(readEmployeeSchedule).mockResolvedValue({ blocks: [] } as any)
  vi.mocked(publishEmployeeSchedule).mockResolvedValue({ revision: 1, publishedAt: "2026-06-01T12:00:00Z" })
})
describe("schedule API", () => {
  it("requires a real session for all methods", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    for (const [method, handler] of [["GET", GET], ["PUT", PUT], ["POST", POST]] as const) {
      expect((await handler(request(method, method === "GET" ? undefined : {}))).status).toBe(401)
    }
    expect(readEmployeeSchedule).not.toHaveBeenCalled()
  })
  it.each(["EMPLEADO", "BAKERY", "OBRADOR"])("rejects %s attempting to read another user's schedule", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "worker", role } } as any)
    const response = await GET(new Request("http://localhost/?week=2026-06-01&userId=other") as NextRequest)
    expect(response.status).toBe(403)
    expect(readEmployeeSchedule).not.toHaveBeenCalled()
  })
  it("uses the authenticated employee when no target is supplied", async () => {
    const response = await GET(request())
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(readEmployeeSchedule).toHaveBeenCalledWith({ id: "worker", role: "EMPLEADO" }, "2026-06-01", undefined)
  })
  it("allows an employee to request their own personal schedule explicitly", async () => {
    expect((await GET(new Request("http://localhost/?week=2026-06-01&userId=worker") as NextRequest)).status).toBe(200)
    expect(readEmployeeSchedule).toHaveBeenCalledWith({ id: "worker", role: "EMPLEADO" }, "2026-06-01", "worker")
  })
  it.each(["ADMIN", "SOCIO"])("lets %s request the selected employee, not the manager's own schedule", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role } } as any)
    expect((await GET(new Request("http://localhost/?week=2026-06-01&userId=worker") as NextRequest)).status).toBe(200)
    expect(readEmployeeSchedule).toHaveBeenCalledWith({ id: "manager", role }, "2026-06-01", "worker")
  })
  it.each(["", "x".repeat(101)])("rejects invalid personal schedule selectors before querying", async (userId) => {
    expect((await GET(new Request(`http://localhost/?week=2026-06-01&userId=${userId}`) as NextRequest)).status).toBe(400)
    expect(readEmployeeSchedule).not.toHaveBeenCalled()
  })
  it("rejects malformed or non-Monday weeks before reading", async () => {
    for (const week of ["oops", "2026-06-02"]) expect((await GET(request("GET", undefined, week))).status).toBe(400)
    expect(readEmployeeSchedule).not.toHaveBeenCalled()
  })
  it.each(["EMPLOYEE", "BAKERY", "OBRADOR"])("forbids %s from publishing or confirming attendance", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "worker", role } } as any)
    expect((await PUT(request("PUT", {}))).status).toBe(403)
    expect((await POST(request("POST", {}))).status).toBe(403)
    expect(publishEmployeeSchedule).not.toHaveBeenCalled()
    expect(confirmScheduleHoliday).not.toHaveBeenCalled()
  })
  it.each(["ADMIN", "SOCIO"])("publishes as %s and does not trust a submitted actor", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role } } as any)
    const body = { startsOn: "2026-06-01", blocks: [], expectedRevision: 0, actorId: "forged" }
    expect((await PUT(request("PUT", body))).status).toBe(200)
    expect(publishEmployeeSchedule).toHaveBeenCalledWith({ id: "manager", role }, body)
  })
  it("returns conflicts privately without exposing internal errors", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "ADMIN" } } as any)
    vi.mocked(publishEmployeeSchedule).mockRejectedValue(new EmployeeProfileError("Semana modificada", 409))
    const response = await PUT(request("PUT", {}))
    expect(response.status).toBe(409)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(await response.json()).toEqual({ error: "Semana modificada" })
  })
  it("limits both publication and confirmation request sizes", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "ADMIN" } } as any)
    expect((await PUT(request("PUT", { text: "x".repeat(200001) }))).status).toBe(413)
    expect((await POST(request("POST", { text: "x".repeat(2001) }))).status).toBe(413)
    expect(publishEmployeeSchedule).not.toHaveBeenCalled()
    expect(confirmScheduleHoliday).not.toHaveBeenCalled()
  })
  it("passes the explicitly selected team to the service, using authenticated actor identity", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "ADMIN" } } as any)
    expect((await GET(new Request("http://localhost/?week=2026-06-01&team=BAKERY") as NextRequest)).status).toBe(200)
    expect(readEmployeeSchedule).toHaveBeenCalledWith({ id: "manager", role: "ADMIN" }, "2026-06-01", undefined, "BAKERY")
  })
  it.each(["", "ADMIN", "OBRADOR"])("rejects invalid weekly team selector %s before the service", async (team) => {
    expect((await GET(new Request(`http://localhost/?week=2026-06-01&team=${team}`) as NextRequest)).status).toBe(400)
    expect(readEmployeeSchedule).not.toHaveBeenCalled()
  })
  it("lets the bakery self-view resolve its own team without requiring a team from the browser", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "baker", role: "OBRADOR" } } as any)
    expect((await GET(new Request("http://localhost/?week=2026-06-01&userId=baker") as NextRequest)).status).toBe(200)
    expect(readEmployeeSchedule).toHaveBeenCalledWith({ id: "baker", role: "OBRADOR" }, "2026-06-01", "baker")
  })
  it("returns a safe migration-required response when the new team column is missing", async () => {
    vi.mocked(readEmployeeSchedule).mockRejectedValue(new Prisma.PrismaClientKnownRequestError("missing team", { code: "P2022", clientVersion: "test" }))
    const response = await GET(request())
    expect(response.status).toBe(503)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(await response.json()).toEqual({ error: "El apartado de empleados requiere aplicar su migración de base de datos" })
  })
})
