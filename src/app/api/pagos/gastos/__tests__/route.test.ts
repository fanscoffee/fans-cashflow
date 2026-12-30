import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => {
  const currentExpense = { findMany: vi.fn(), count: vi.fn() }
  return {
    prisma: {
      userPaymentAssignment: { findFirst: vi.fn() },
      currentExpense,
      $transaction: (run: (tx: { currentExpense: typeof currentExpense }) => unknown) => run({ currentExpense }),
    },
  }
})

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}))

vi.mock("@/lib/payments", async () => {
  const actual = await vi.importActual<typeof import("@/lib/payments")>("@/lib/payments")
  return { ...actual, createExpense: vi.fn(), requirePaymentFunction: vi.fn() }
})

import { GET, POST } from "../route"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { createExpense, requirePaymentFunction } from "@/lib/payments"

const request = new Request("http://localhost/api/pagos/gastos") as unknown as NextRequest

describe("GET /api/pagos/gastos", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requirePaymentFunction).mockResolvedValue(undefined)
  })

  it("is restricted to ADMIN and PARTNER", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee-1", role: "EMPLEADO" } } as any)

    const response = await GET(request)

    expect(response.status).toBe(403)
    expect(prisma.currentExpense.findMany).not.toHaveBeenCalled()
  })

  it("returns the trace including its source shift for PARTNER", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([{
      id: "expense-1",
      shift: { id: "shift-1", date: new Date("2026-08-31"), shift: "mañana" },
    }] as any)

    const response = await GET(request)

    expect(response.status).toBe(200)
    expect(prisma.currentExpense.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: { not: "VOID" } },
      include: expect.objectContaining({
        shift: { select: { id: true, date: true, shift: true } },
      }),
      take: 500,
    }))
    await expect(response.json()).resolves.toMatchObject([{ id: "expense-1", shift: { id: "shift-1" } }])
  })

  it("applies the month and search before paginating past the 500 most recent expenses", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(prisma.currentExpense.count).mockResolvedValue(540)
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([{ id: "expense-521", shift: null }] as any)

    const response = await GET(new Request(`${request.url}?page=27&pageSize=20&month=2025-12&search=Vale`) as NextRequest)
    const where = expect.objectContaining({
      status: { not: "VOID" },
      accrualDate: { gte: new Date("2025-12-01"), lt: new Date("2026-01-01") },
      OR: expect.arrayContaining([
        { concept: { contains: "Vale", mode: "insensitive" } },
        { receipt: { in: ["INTERNAL_VOUCHER"] } },
      ]),
    })

    expect(response.status).toBe(200)
    expect(prisma.currentExpense.count).toHaveBeenCalledWith({ where })
    expect(prisma.currentExpense.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where,
      skip: 520,
      take: 20,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }))
    await expect(response.json()).resolves.toEqual({
      expenses: [{ id: "expense-521", shift: null }],
      page: 27,
      pageSize: 20,
      total: 540,
    })
  })

  it("returns the last available page if the requested page no longer exists", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(prisma.currentExpense.count).mockResolvedValue(40)
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([{ id: "expense-40" }] as any)

    const response = await GET(new Request(`${request.url}?page=3`) as NextRequest)

    expect(response.status).toBe(200)
    expect(prisma.currentExpense.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }))
    await expect(response.json()).resolves.toMatchObject({ page: 2, total: 40 })
  })

  it("rejects an invalid month instead of loading an unrelated period", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)

    const response = await GET(new Request(`${request.url}?page=1&month=2025-13`) as NextRequest)

    expect(response.status).toBe(400)
    expect(prisma.currentExpense.count).not.toHaveBeenCalled()
    expect(prisma.currentExpense.findMany).not.toHaveBeenCalled()
  })

  it("creates an extra expense without a shift or invoice", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(createExpense).mockResolvedValue({ id: "expense-extra-1", shiftId: null, status: "REGISTERED" } as any)

    const response = await POST(new Request("http://localhost/api/pagos/gastos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "BAKERY",
        categoryId: "category-1",
        concept: "Compra urgente de material",
        accrualDate: "2026-11-12",
        amount: 24.5,
        receipt: "NO_RECEIPT",
      }),
    }) as unknown as NextRequest)

    expect(response.status).toBe(201)
    expect(requirePaymentFunction).toHaveBeenCalledWith("partner-1", "REQUEST", "BAKERY", "SOCIO")
    expect(createExpense).toHaveBeenCalledWith({ id: "partner-1", role: "SOCIO" }, expect.objectContaining({ entity: "BAKERY", receipt: "NO_RECEIPT", concept: "Compra urgente de material" }))
    await expect(response.json()).resolves.toMatchObject({ id: "expense-extra-1", shiftId: null, status: "REGISTERED" })
  })
})
