import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: {
  user: { findMany: vi.fn() }, employeeProfile: { findUnique: vi.fn() },
  employeePayslip: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
} }))
vi.mock("@/lib/employee-storage", () => ({ getEmployeeStorage: vi.fn(), maxPayslipBytes: 6291456 }))
vi.mock("@/lib/employee-profile-service", async (original) => {
  const actual = await original<typeof import("@/lib/employee-profile-service")>()
  return { ...actual, readEmployeeProfile: vi.fn(), changeEmployeeProfile: vi.fn(), lockEmployee: vi.fn(), auditEmployee: vi.fn() }
})
import { auth } from "@/lib/auth"
import { employeeTeamUserWhere } from "@/lib/employee-team-queries"
import { prisma } from "@/lib/prisma"
import { readEmployeeProfile, changeEmployeeProfile, auditEmployee } from "@/lib/employee-profile-service"
import { getEmployeeStorage } from "@/lib/employee-storage"
import { GET as list } from "../route"
import { GET as profile, PATCH } from "../[userId]/route"
import { POST as upload } from "../[userId]/nominas/route"
import { GET as download, DELETE as withdraw } from "../nominas/[id]/route"

const context = { params: Promise.resolve({ userId: "worker" }) }
const payslipContext = { params: Promise.resolve({ id: "payslip" }) }
const req = (method = "GET", body?: unknown) => new Request("http://localhost/api/empleados/worker?year=2026", { method, ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}) }) as NextRequest
const storage = { upload: vi.fn(), remove: vi.fn(), download: vi.fn() }
function as(role: string, id = "manager") { vi.mocked(auth).mockResolvedValue({ user: { id, role } } as any) }

describe("employee API privacy and payroll", () => {
  afterEach(() => vi.unstubAllEnvs())
  beforeEach(() => {
    vi.resetAllMocks()
    as("ADMIN")
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "worker", name: "Empleado", email: "worker@example.test" }] as any)
    vi.mocked(readEmployeeProfile).mockResolvedValue({ user: { id: "worker" }, year: 2026 } as any)
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue({ id: "profile", user: { role: "EMPLOYEE" } } as any)
    vi.mocked(prisma.employeePayslip.findUnique).mockResolvedValue({ id: "payslip", storageKey: "private.pdf", fileName: "nomina.pdf", withdrawnAt: null, profile: { userId: "worker" } } as any)
    vi.mocked(prisma.employeePayslip.create).mockResolvedValue({ id: "new-slip" } as any)
    vi.mocked(getEmployeeStorage).mockResolvedValue(storage as any)
    storage.upload.mockResolvedValue({ error: null })
    storage.remove.mockResolvedValue({ error: null })
    storage.download.mockResolvedValue({ error: null, data: { arrayBuffer: async () => new TextEncoder().encode("%PDF-private").buffer } })
  })
  it("requires authentication for profile and payroll", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    expect((await profile(req(), context)).status).toBe(401)
    expect((await download(req(), payslipContext)).status).toBe(401)
    expect(readEmployeeProfile).not.toHaveBeenCalled()
  })
  it.each(["EMPLOYEE", "EMPLEADO", "BAKERY", "OBRADOR"])("lets %s read only their own profile, with private cache headers", async (role) => {
    as(role, "worker")
    const response = await profile(req(), context)
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect((await profile(req(), { params: Promise.resolve({ userId: "other-worker" }) })).status).toBe(403)
    expect(readEmployeeProfile).toHaveBeenCalledOnce()
  })
  it.each(["EMPLOYEE", "BAKERY"])("denies directory access and every write for %s", async (role) => {
    as(role, "worker")
    expect((await list(req())).status).toBe(403)
    expect((await PATCH(req("PATCH", { action: "PROFILE", startDate: "2026-01-01" }), context)).status).toBe(403)
    expect((await PATCH(req("PATCH", { action: "TEAMS", teams: ["COFFEE_SHOP", "BAKERY"] }), context)).status).toBe(403)
    expect((await upload(req("POST"), context)).status).toBe(403)
    expect((await withdraw(req("DELETE"), payslipContext)).status).toBe(403)
    expect(changeEmployeeProfile).not.toHaveBeenCalled()
    expect(getEmployeeStorage).not.toHaveBeenCalled()
  })
  it.each(["ADMIN", "SOCIO"])("allows %s management without exposing full user rows", async (role) => {
    as(role)
    expect((await list(req())).status).toBe(200)
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: { id: true, name: true, email: true } }))
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: employeeTeamUserWhere("COFFEE_SHOP") }))
    expect((await PATCH(req("PATCH", { action: "PROFILE", startDate: "2026-01-01" }), context)).status).toBe(200)
    expect(changeEmployeeProfile).toHaveBeenCalledWith("worker", "manager", { action: "PROFILE", startDate: "2026-01-01" })
  })
  it("rejects invalid years before loading records", async () => {
    expect((await profile(new Request("http://localhost/?year=oops") as NextRequest, context)).status).toBe(400)
    expect(readEmployeeProfile).not.toHaveBeenCalled()
  })
  it("lists only active and reactivated employees, without changing historical records", async () => {
    const accounts = [
      { id: "active", name: "Persona activa", email: "active@example.test", role: "EMPLOYEE", authVersion: 0 },
      { id: "revoked", name: "Persona inactiva", email: "revoked@example.test", role: "EMPLOYEE", authVersion: -1 },
      { id: "restored", name: "Persona reactivada", email: "restored@example.test", role: "EMPLOYEE", authVersion: 1000000000 },
    ]
    vi.mocked(prisma.user.findMany).mockImplementationOnce((args) => {
      const where = args?.where as { authVersion: { gte: number } }
      expect(args?.where).toEqual(employeeTeamUserWhere("COFFEE_SHOP"))
      return Promise.resolve(accounts.filter((account) => account.role === "EMPLOYEE" && account.authVersion >= where.authVersion.gte)
        .map(({ id, name, email }) => ({ id, name, email }))) as any
    })
    const response = await list(req())
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(await response.json()).toEqual({ employees: [
      { id: "active", name: "Persona activa", email: "active@example.test" },
      { id: "restored", name: "Persona reactivada", email: "restored@example.test" },
    ] })
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(prisma.employeePayslip.update).not.toHaveBeenCalled()
  })
  it("returns an empty active directory when no account can be selected", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([])
    expect(await (await list(req())).json()).toEqual({ employees: [] })
  })
  it.each(["EMPLOYEE", "BAKERY", "OBRADOR"])("does not disclose or fetch another worker's payslip to %s", async (role) => {
    as(role, "another-worker")
    expect((await download(req(), payslipContext)).status).toBe(404)
    expect(getEmployeeStorage).not.toHaveBeenCalled()
  })
  it.each(["EMPLOYEE", "BAKERY", "OBRADOR"])("proxies %s's authorized PDF with no reusable signed URL or public caching", async (role) => {
    as(role, "worker")
    const response = await download(req(), payslipContext)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-disposition")).toContain("attachment")
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(await response.text()).toBe("%PDF-private")
    expect(storage.download).toHaveBeenCalledWith("private.pdf")
    expect(auditEmployee).toHaveBeenCalledWith(prisma, "worker", "worker", "EMPLOYEE_PAYSLIP_SERVED", { id: "payslip" })
  })
  it("keeps scheduling/profile management separate from restricted HR access, without loading payroll", async () => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", "restricted")
    vi.stubEnv("PAYROLL_MANAGER_USER_IDS", "hr-manager")
    as("PARTNER", "scheduler")
    const response = await profile(req(), context)
    expect(response.status).toBe(200)
    expect(readEmployeeProfile).toHaveBeenCalledWith("worker", 2026, false)
    expect(await response.json()).toMatchObject({ payrollAccess: { read: false, manage: false } })
    expect((await download(req(), payslipContext)).status).toBe(404)
    expect((await upload(req("POST"), context)).status).toBe(403)
    expect((await withdraw(req("DELETE"), payslipContext)).status).toBe(403)
    expect(getEmployeeStorage).not.toHaveBeenCalled()
    expect((await PATCH(req("PATCH", { action: "PROFILE", startDate: "2026-01-01" }), context)).status).toBe(200)
  })
  it("permits explicitly assigned HR managers and does not send PDFs when auditing fails", async () => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", "restricted")
    vi.stubEnv("PAYROLL_MANAGER_USER_IDS", "hr-manager")
    as("PARTNER", "hr-manager")
    expect((await download(req(), payslipContext)).status).toBe(200)
    vi.mocked(auditEmployee).mockRejectedValueOnce(new Error("audit unavailable"))
    expect((await download(req(), payslipContext)).status).toBe(500)
  })
  it("keeps withdrawn payslips unavailable even to the employee who owns them", async () => {
    as("EMPLOYEE", "worker")
    vi.mocked(prisma.employeePayslip.findUnique).mockResolvedValue({ withdrawnAt: new Date() } as any)
    expect((await download(req(), payslipContext)).status).toBe(404)
    expect(storage.download).not.toHaveBeenCalled()
  })
  it("withdraws logically and records the responsible manager", async () => {
    expect((await withdraw(req("DELETE"), payslipContext)).status).toBe(200)
    expect(prisma.employeePayslip.update).toHaveBeenCalledWith({ where: { id: "payslip" }, data: { withdrawnAt: expect.any(Date) } })
    expect(auditEmployee).toHaveBeenCalled()
    expect(storage.remove).not.toHaveBeenCalled()
  })
  function uploadRequest(contents = "%PDF-example", type = "application/pdf") {
    const file = new File([contents], "nomina.pdf", { type })
    Object.defineProperty(file, "arrayBuffer", { value: async () => new TextEncoder().encode(contents).buffer })
    const form = new Map<string, unknown>([["year", "2026"], ["month", "12"], ["file", file]])
    return { formData: async () => form } as unknown as NextRequest
  }
  it("publishes only a private PDF and never returns its storage path", async () => {
    const response = await upload(uploadRequest(), context)
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ id: "new-slip" })
    expect(storage.upload).toHaveBeenCalledWith(expect.stringMatching(/^worker\/2026\/.+\.pdf$/), expect.any(Buffer), { contentType: "application/pdf", upsert: false })
    expect(prisma.employeePayslip.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ uploadedById: "manager", profileId: "profile", year: 2026, month: 12 }) }))
  })
  it.each([["not-pdf", "application/pdf"], ["%PDF-example", "image/png"]])("rejects invalid payroll content/MIME %s %s before storage", async (contents, type) => {
    expect((await upload(uploadRequest(contents, type), context)).status).toBe(400)
    expect(getEmployeeStorage).not.toHaveBeenCalled()
  })
  it("compensates a failed metadata transaction by removing the uploaded object", async () => {
    vi.mocked(prisma.employeePayslip.create).mockRejectedValue(new Error("database unavailable"))
    expect((await upload(uploadRequest(), context)).status).toBe(500)
    expect(storage.remove).toHaveBeenCalledWith([expect.stringMatching(/^worker\/2026\//)])
  })
  it("rejects oversized files and invalid periods before calling storage", async () => {
    const oversized = new File(["%PDF-"], "large.pdf", { type: "application/pdf" })
    Object.defineProperty(oversized, "size", { value: 6291457 })
    const request = { formData: async () => new Map([["year", "2026"], ["month", "12"], ["file", oversized]] as [string, unknown][]) } as unknown as NextRequest
    expect((await upload(request, context)).status).toBe(400)
    const invalidPeriod = { formData: async () => new Map([["year", "2026"], ["month", "13"]]) } as unknown as NextRequest
    expect((await upload(invalidPeriod, context)).status).toBe(400)
    expect(getEmployeeStorage).not.toHaveBeenCalled()
  })
  it("selects only active bakery users for the bakery directory, without broadening the default", async () => {
    expect((await list(new Request("http://localhost/api/empleados?team=BAKERY") as NextRequest)).status).toBe(200)
    expect(prisma.user.findMany).toHaveBeenLastCalledWith({
      where: employeeTeamUserWhere("BAKERY"), select: { id: true, name: true, email: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
    })
    await list(req())
    expect(prisma.user.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: employeeTeamUserWhere("COFFEE_SHOP") }))
  })
  it.each(["", "ADMIN", "OBRADOR"])("rejects invalid directory teams (%s) before querying", async (team) => {
    expect((await list(new Request(`http://localhost/api/empleados?team=${team}`) as NextRequest)).status).toBe(400)
    expect(prisma.user.findMany).not.toHaveBeenCalled()
  })
  it("allows an HR-authorized manager to publish a bakery payslip using the same private PDF storage", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue({ id: "bakery-profile", user: { role: "BAKERY" } } as any)
    expect((await upload(uploadRequest(), context)).status).toBe(201)
    expect(prisma.employeePayslip.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ profileId: "bakery-profile", uploadedById: "manager" }) }))
    expect(auditEmployee).toHaveBeenCalledWith(prisma, "manager", "worker", "EMPLOYEE_PAYSLIP_UPLOADED", expect.any(Object))
  })
  it("does not infer payroll eligibility from a configured non-worker profile", async () => {
    vi.mocked(prisma.employeeProfile.findUnique).mockResolvedValue({ id: "profile", user: { role: "PARTNER" } } as any)
    expect((await upload(uploadRequest(), context)).status).toBe(409)
    expect(getEmployeeStorage).not.toHaveBeenCalled()
  })
})
