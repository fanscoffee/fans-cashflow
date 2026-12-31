import { describe, expect, it, vi, beforeEach } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    fundAddition: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    shift: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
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

describe("Fund Additions API /api/fund-additions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback({
      $executeRaw: vi.fn().mockResolvedValue(0),
      fundAddition: prisma.fundAddition,
      shift: prisma.shift,
    }))
  })

  describe("GET", () => {
    it("returns 401 when not authenticated", async () => {
      vi.mocked(auth).mockResolvedValue(null as any)
      const res = await GET(mockRequest("http://localhost/api/fund-additions"))
      expect(res.status).toBe(401)
    })

    it("returns additions list", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)
      vi.mocked(prisma.fundAddition.findMany).mockResolvedValue([
        { id: "a1", amount: 100 },
      ] as any)

      const res = await GET(mockRequest("http://localhost/api/fund-additions"))
      expect(res.status).toBe(200)
    })
    it("returns the effective amount and visible history while preserving the original in storage", async () => {
      vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "PARTNER" } } as any)
      vi.mocked(prisma.fundAddition.findMany).mockResolvedValue([{ id: "addition", amount: 280, corrections: [
        { id: "correction", revision: 1, previousAmount: 280, amount: 180, difference: -100, reason: "Error", createdBy: { name: "Responsable" } },
      ] }] as any)
      const response = await GET(mockRequest("http://localhost/api/fund-additions"))
      expect(await response.json()).toMatchObject([{ originalAmount: 280, amount: 180, revision: 1, corrections: [{ difference: -100 }] }])
      expect(response.headers.get("cache-control")).toBe("private, no-store")
      expect(prisma.fundAddition.findMany).toHaveBeenCalledWith(expect.objectContaining({ include: expect.objectContaining({
        corrections: { orderBy: { revision: "desc" }, include: { createdBy: { select: { name: true, email: true } } } },
      }) }))
    })
  })

  describe("POST", () => {
    it("returns 401 when not authenticated", async () => {
      vi.mocked(auth).mockResolvedValue(null as any)
      const res = await POST(mockRequest("http://localhost/api/fund-additions", "POST"))
      expect(res.status).toBe(401)
    })

  it("returns 403 for EMPLOYEE role", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "2", role: "EMPLEADO" },
      } as any)

      const res = await POST(mockRequest("http://localhost/api/fund-additions", "POST", {
        amount: 100,
      }))
      expect(res.status).toBe(403)
    })

  it("creates addition for PARTNER role", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "3", role: "SOCIO" },
      } as any)
      vi.mocked(prisma.fundAddition.create).mockResolvedValue({
        id: "a1", amount: 100,
      } as any)
      vi.mocked(prisma.shift.findFirst).mockResolvedValue(null)

      const res = await POST(mockRequest("http://localhost/api/fund-additions", "POST", {
        amount: 100, description: "Test",
      }))
      expect(res.status).toBe(201)
    })

    it("adds the deposit to the open shift atomically", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "3", role: "SOCIO" },
      } as any)
      vi.mocked(prisma.fundAddition.create).mockResolvedValue({
        id: "a1", amount: 160,
      } as any)
      vi.mocked(prisma.shift.findFirst).mockResolvedValue({ id: "shift-1", status: "ABIERTO" } as any)
      vi.mocked(prisma.shift.update).mockResolvedValue({ id: "shift-1" } as any)

      const res = await POST(mockRequest("http://localhost/api/fund-additions", "POST", {
        amount: 160, description: "30/09 TARDE",
      }))

      expect(res.status).toBe(201)
      expect(prisma.shift.update).toHaveBeenCalledWith({
        where: { id: "shift-1" },
        data: {
          openingFund: { increment: 160 },
          closingFund: { increment: 160 },
        },
      })
    })

    it("returns 400 for invalid data", async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: "1", role: "ADMIN" },
      } as any)

      const res = await POST(mockRequest("http://localhost/api/fund-additions", "POST", {
        amount: -5,
      }))
      expect(res.status).toBe(400)
    })
  })
})
