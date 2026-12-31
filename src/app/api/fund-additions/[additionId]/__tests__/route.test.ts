import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: vi.fn(), $executeRaw: vi.fn(),
  fundAddition: { findUnique: vi.fn() },
  fundAdditionCorrection: { create: vi.fn() },
  shift: { findFirst: vi.fn(), update: vi.fn() }, auditEvent: { create: vi.fn() },
} }))
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import { GET, PATCH } from "../route"

const context = { params: Promise.resolve({ additionId: "addition" }) }
const input = { amount: 180, reason: "Error de introducción", expectedRevision: 0, expectedAmount: 280, expectedImpact: { openShiftId: "open", fund: 500 } }
function request(method = "GET", body?: unknown, query = "?amount=180") {
  return new Request(`http://localhost/api/fund-additions/addition${query}`, {
    method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  }) as NextRequest
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "PARTNER" } } as any)
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
  vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue({ id: "addition", amount: 280, corrections: [] } as any)
  vi.mocked(prisma.fundAdditionCorrection.create).mockResolvedValue({ id: "correction", revision: 1 } as any)
  vi.mocked(prisma.shift.findFirst).mockResolvedValue({ id: "open", openingFund: 500, closingFund: 500, date: new Date("2026-12-31T00:00:00Z"), shift: "tarde" } as any)
})

describe("fund correction API", () => {
  it("requires authentication for preview and mutation", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    expect((await GET(request(), context)).status).toBe(401)
    expect((await PATCH(request("PATCH", input), context)).status).toBe(401)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it.each(["EMPLOYEE", "EMPLEADO", "BAKERY", "OBRADOR", "unknown"])("denies %s without querying or writing deposits", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "worker", role } } as any)
    const preview = await GET(request(), context)
    const mutation = await PATCH(request("PATCH", input), context)
    expect(preview.status).toBe(403)
    expect(mutation.status).toBe(403)
    expect(mutation.headers.get("cache-control")).toBe("private, no-store")
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("previews without writes and uses a private response", async () => {
    const response = await GET(request(), context)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ previousAmount: 280, amount: 180, difference: -100, fund: 500, resultingFund: 400 })
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
  it.each(["", "?amount=", "?amount=x", "?amount=0", "?amount=1.005"])("rejects invalid preview amount %s", async (query) => {
    expect((await GET(request("GET", undefined, query), context)).status).toBe(400)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("saves the reviewed correction with session actor, not a body-supplied actor", async () => {
    const response = await PATCH(request("PATCH", input), context)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ correctionId: "correction", revision: 1, difference: -100 })
    expect(prisma.fundAdditionCorrection.create).toHaveBeenCalledWith({ data: expect.objectContaining({ createdById: "manager" }) })
    expect((await PATCH(request("PATCH", { ...input, actorId: "other" }), context)).status).toBe(400)
  })
  it("returns 409 for a stale reviewed balance without any mutation", async () => {
    const response = await PATCH(request("PATCH", { ...input, expectedImpact: { openShiftId: "open", fund: 450 } }), context)
    expect(response.status).toBe(409)
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
  })
  it("rejects malformed or oversized bodies", async () => {
    const invalid = new Request("http://localhost/api/fund-additions/addition", { method: "PATCH", body: "{" }) as NextRequest
    expect((await PATCH(invalid, context)).status).toBe(400)
    expect((await PATCH(request("PATCH", { ...input, reason: "x".repeat(5001) }), context)).status).toBe(413)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it("fails closed with 503 when the correction table is missing", async () => {
    vi.mocked(prisma.fundAddition.findUnique).mockRejectedValue(new Prisma.PrismaClientKnownRequestError("private connection", { code: "P2021", clientVersion: "7.10.0" }))
    const response = await GET(request(), context)
    expect(response.status).toBe(503)
    expect(JSON.stringify(await response.json())).not.toContain("private connection")
  })
})
