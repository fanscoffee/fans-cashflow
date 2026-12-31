import { describe, expect, it, vi, beforeEach } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    shift: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    fundAddition: {
      aggregate: vi.fn(),
    },
    fundAdditionCorrection: { aggregate: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock("@/lib/auth", () => ({
  auth: vi.fn() as unknown as () => Promise<null>,
}))

import { GET, POST } from "../route"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

function mockRequest(url: string, method = "GET", body?: object) {
  const opts: RequestInit = { method }
  if (body) {
    opts.headers = { "Content-Type": "application/json" }
    opts.body = JSON.stringify(body)
  }
  return new Request(url, opts) as unknown as NextRequest
}

describe("Shifts API /api/shifts", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: null } } as any)
    vi.mocked(prisma.fundAdditionCorrection.updateMany).mockResolvedValue({ count: 0 })
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback({
      $executeRaw: vi.fn().mockResolvedValue(0),
      shift: prisma.shift,
      fundAddition: prisma.fundAddition,
      fundAdditionCorrection: prisma.fundAdditionCorrection,
    }))
  })

  describe("GET", () => {
    it("returns 401 when not authenticated", async () => {
      vi.mocked(auth).mockResolvedValue(null as any)
      const res = await GET(mockRequest("http://localhost/api/shifts"))
      expect(res.status).toBe(401)
    })

    it("returns all shifts for ADMIN", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findMany).mockResolvedValue([
        { id: "s1", shift: "mañana" },
      ] as any)

      const res = await GET(mockRequest("http://localhost/api/shifts"))
      expect(res.status).toBe(200)
      expect(prisma.shift.findMany).toHaveBeenCalled()
    })

    it("includes current expenses linked to each shift", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findMany).mockResolvedValue([])

      const res = await GET(mockRequest("http://localhost/api/shifts"))

      expect(res.status).toBe(200)
      expect(prisma.shift.findMany).toHaveBeenCalledWith(expect.objectContaining({
        include: expect.objectContaining({
          currentExpenses: expect.objectContaining({
            where: { status: { not: "VOID" } },
            orderBy: { createdAt: "asc" },
          }),
        }),
      }))
    })

    it("returns open and last closed shift for EMPLOYEE", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "2", role: "EMPLEADO" },
      } as any)
      vi.mocked(prisma.shift.findFirst)
        .mockResolvedValueOnce({ id: "open", status: "ABIERTO" } as any)
        .mockResolvedValueOnce({ id: "closed", status: "CERRADO" } as any)

      const res = await GET(mockRequest("http://localhost/api/shifts"))
      expect(res.status).toBe(200)
    })
  })

  describe("POST", () => {
    it("includes and consumes pending rectifications in the new shift under the fund lock", async () => {
      vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "PARTNER" } } as any)
      vi.mocked(prisma.shift.findFirst).mockResolvedValue(null)
      vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({ _sum: { amount: 280 } } as any)
      vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: -100 } } as any)
      vi.mocked(prisma.shift.create).mockResolvedValue({ id: "new-shift" } as any)
      const response = await POST(mockRequest("http://localhost/api/shifts", "POST", { date: "2026-07-22", shift: "mañana" }))
      expect(response.status).toBe(201)
      const values = vi.mocked(prisma.shift.create).mock.calls[0][0]!.data
      expect(values.openingFund?.toString()).toBe("180")
      expect(values.closingFund?.toString()).toBe("180")
      expect(prisma.fundAdditionCorrection.updateMany).toHaveBeenCalledWith({ where: { appliedShiftId: null }, data: { appliedShiftId: "new-shift" } })
      expect(vi.mocked(prisma.shift.create).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(prisma.fundAdditionCorrection.updateMany).mock.invocationCallOrder[0])
    })
    it("returns 401 when not authenticated", async () => {
      vi.mocked(auth).mockResolvedValue(null as any)
      const res = await POST(mockRequest("http://localhost/api/shifts", "POST"))
      expect(res.status).toBe(401)
    })

    it("returns 400 when there is already an open shift", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findFirst).mockResolvedValue({ id: "open" } as any)

      const res = await POST(mockRequest("http://localhost/api/shifts", "POST", {
        date: "2026-07-22", shift: "mañana",
      }))
      expect(res.status).toBe(400)
    })

    it("returns 400 for invalid data", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findFirst).mockResolvedValue(null)

      const res = await POST(mockRequest("http://localhost/api/shifts", "POST", {
        date: "2026-07-22", shift: "invalid",
      }))
      expect(res.status).toBe(400)
    })

    it("returns 400 when shift already exists for the same date and period", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findFirst)
        .mockResolvedValueOnce(null) // openShift check
        .mockResolvedValueOnce({ id: "existing" } as any) // existingShift check

      const res = await POST(mockRequest("http://localhost/api/shifts", "POST", {
        date: "2026-07-22", shift: "mañana",
      }))
      expect(res.status).toBe(400)
    })

    it("creates shift with the correct fund", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.shift.findFirst)
        .mockResolvedValueOnce(null) // openShift
        .mockResolvedValueOnce(null) // existingShift
        .mockResolvedValueOnce(null) // lastShift
      vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({
        _sum: { amount: 200 },
      } as any)
      vi.mocked(prisma.shift.create).mockResolvedValue({
        id: "new", openingFund: 200,
      } as any)

      const res = await POST(mockRequest("http://localhost/api/shifts", "POST", {
        date: "2026-07-22", shift: "mañana",
      }))
      expect(res.status).toBe(201)
      expect(prisma.shift.create).toHaveBeenCalled()
    })
  })
})
