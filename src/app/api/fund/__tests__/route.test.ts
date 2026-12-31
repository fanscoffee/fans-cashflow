import { describe, expect, it, vi, beforeEach } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    shift: {
      findFirst: vi.fn(),
    },
    fundAddition: {
      aggregate: vi.fn(),
    },
    fundAdditionCorrection: { aggregate: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock("@/lib/auth", () => ({
  auth: vi.fn() as unknown as () => Promise<null>,
}))

import { GET } from "../route"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

function mockRequest(url: string) {
  return new Request(url) as unknown as NextRequest
}

describe("Fund API /api/fund", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: null } } as any)
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
  })

  it("returns 401 when not authenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    const res = await GET(mockRequest("http://localhost/api/fund"))
    expect(res.status).toBe(401)
  })

  it("returns the fund based on the last shift and additions", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "s1",
        closingFund: 500,
        createdAt: new Date("2026-07-20"),
        closedAt: new Date("2026-07-20T12:00:00Z"),
      } as any)
    vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({
      _sum: { amount: 150 },
    } as any)

    const res = await GET(mockRequest("http://localhost/api/fund"))
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.fund).toBe(650)
  })

  it("returns the open shift closingFund when a shift is open", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findFirst).mockResolvedValueOnce({
      id: "s-open",
      status: "ABIERTO",
      closingFund: 999.5,
    } as any)

    const res = await GET(mockRequest("http://localhost/api/fund"))
    const data = await res.json()
    expect(data.fund).toBe(999.5)
  })

  it("returns 0 when no shifts and no additions", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({
      _sum: { amount: null },
    } as any)

    const res = await GET(mockRequest("http://localhost/api/fund"))
    const data = await res.json()
    expect(data.fund).toBe(0)
  })
  it("includes unapplied corrections once even without an open shift", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "PARTNER" } } as any)
    vi.mocked(prisma.shift.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({ _sum: { amount: 280 } } as any)
    vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: -100 } } as any)
    const response = await GET(mockRequest("http://localhost/api/fund"))
    expect(await response.json()).toEqual({ fund: 180 })
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(prisma.fundAdditionCorrection.aggregate).toHaveBeenCalledWith({ where: { appliedShiftId: null }, _sum: { difference: true } })
  })
})
