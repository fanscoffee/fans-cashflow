import { describe, expect, it, vi, beforeEach } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    shift: {
      findMany: vi.fn(),
    },
    expense: {
      findMany: vi.fn(),
    },
    currentExpense: { findMany: vi.fn() },
    accountingInvoice: { findMany: vi.fn() },
    invoice: { findMany: vi.fn() },
    payment: { findMany: vi.fn() },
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

describe("Dashboard API /api/dashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([])
    vi.mocked(prisma.accountingInvoice.findMany).mockResolvedValue([])
  })

  it("returns 401 when not authenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    const res = await GET(mockRequest("http://localhost/api/dashboard"))
    expect(res.status).toBe(401)
  })

  it("returns dashboard data with month/year params", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findMany).mockResolvedValue([
      {
        id: "s1",
        date: new Date("2026-07-01"),
        shift: "mañana",
        status: "CERRADO",
        cash: 100,
        caixaBankAmount: 50,
        santanderAmount: 30,
        cashExpense: 10,
        openingFund: 200,
        closingFund: 280,
        createdBy: { name: "Admin" },
        expenses: [
          { supplier: "Frutas", amount: 25 },
          { supplier: "Limon", amount: 15 },
        ],
      },
      {
        id: "s2",
        date: new Date("2026-07-01"),
        shift: "tarde",
        status: "CERRADO",
        cash: 80,
        caixaBankAmount: 40,
        santanderAmount: 20,
        cashExpense: 5,
        openingFund: 280,
        closingFund: 320,
        createdBy: { name: "Admin" },
        expenses: [],
      },
    ] as any)

    const res = await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.summary).toBeDefined()
    expect(data.summary.totalShifts).toBe(2)
    expect(data.dailyData).toBeDefined()
    expect(data.shiftData).toHaveLength(2)
    expect(data.summary).toMatchObject({ totalRevenue: 320, totalExpenses: 55, netProfit: 265 })
    expect(data.expenseData).toHaveLength(3)
    expect(data.exportData).toHaveLength(2)
    expect(data.exportExpenses).toHaveLength(4)
    expect(data.exportExpenses.find((expense: any) => expense.proveedor === "Frutas")).toMatchObject({ concepto: "" })
  })

  it("includes the concept of current expenses in the export", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findMany).mockResolvedValue([
      {
        date: new Date("2026-07-02"),
        shift: "mañana",
        status: "CERRADO",
        cash: 0,
        caixaBankAmount: 0,
        santanderAmount: 0,
        cashExpense: 0,
        openingFund: 0,
        closingFund: 0,
        createdBy: { name: "Empleado" },
        expenses: [],
      },
    ] as any)
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([{
      id: "expense", shiftId: "shift", accrualDate: new Date("2026-07-02"),
      concept: "Compra de harina", amount: 25, category: { name: "Suministros" },
      requester: { name: "Empleado" }, shift: { shift: "mañana" },
    }] as any)

    const res = await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))
    const data = await res.json()

    expect(data.exportExpenses).toMatchObject([{
      concepto: "Compra de harina",
      proveedor: "Gasto corriente · Suministros",
      importe: 25,
    }])
  })

  it("uses current month/year when no params", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findMany).mockResolvedValue([])

    const res = await GET(mockRequest("http://localhost/api/dashboard"))
    expect(res.status).toBe(200)
    expect(prisma.shift.findMany).toHaveBeenCalled()
  })

  it("handles shifts with no expenses", async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: "1", role: "ADMIN" },
    } as any)
    vi.mocked(prisma.shift.findMany).mockResolvedValue([
      {
        id: "s1",
        date: new Date("2026-07-01"),
        shift: "mañana",
        status: "ABIERTO",
        cash: 0,
        caixaBankAmount: 0,
        santanderAmount: 0,
        cashExpense: 0,
        openingFund: 0,
        closingFund: 0,
        createdBy: null,
        expenses: [],
      },
    ] as any)

    const res = await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))
    const data = await res.json()
    expect(data.summary.totalRevenue).toBe(0)
    expect(data.summary.totalExpenses).toBe(0)
    expect(data.summary.netProfit).toBe(0)
  })

  function authorize() {
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "PARTNER" } } as any)
    vi.mocked(prisma.shift.findMany).mockResolvedValue([])
  }

  function capture(overrides: Record<string, unknown> = {}) {
    return {
      id: "capture", date: new Date("2026-07-10T00:00:00Z"),
      invoiceNumber: "JUL-01", supplierOrCreditor: "Alquiler", concept: "Local",
      exemptBase: 0, base21: 100, vat21: 21, base10: 0, vat10: 0,
      base4: 0, vat4: 0, base2: 0, vat2: 0, otherVatTaxes: [],
      withholdingTax: 15, createdBy: { name: "Gestor" }, ...overrides,
    }
  }

  it("adds every accounting capture as a monthly expense, linked or unlinked, without reading its operational copy or payments", async () => {
    authorize()
    vi.mocked(prisma.accountingInvoice.findMany).mockResolvedValue([
      capture({ inventoryInvoiceId: "draft-invoice", reconciliationStatus: "LINKED", documentType: "MERCHANDISE_PURCHASE" }),
      capture({ id: "capture-2", inventoryInvoiceId: null, documentType: "EXPENSE", exemptBase: 40, base21: 0, vat21: 0, withholdingTax: 0 }),
    ] as any)

    const response = await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))
    const data = await response.json()
    expect(data.summary).toMatchObject({ totalShifts: 0, totalRevenue: 0, totalExpenses: 146, netProfit: -146 })
    expect(data.resumen.totalGastos).toBe(146)
    expect(data.expenseSources).toContainEqual({ name: "Facturas de Gestoría", total: 146 })
    expect(data.dailyData.find((day: any) => day.date === "2026-07-10")).toMatchObject({
      revenue: 0, expenses: 146, gastos: 146, operatingExpenses: 0, accountingExpenses: 146,
    })
    expect(data.exportExpenses).toHaveLength(2)
    expect(data.exportExpenses[0]).toMatchObject({ origen: "Gestoría", factura: "JUL-01", importe: 106, proveedor: "Alquiler" })
    expect(prisma.invoice.findMany).not.toHaveBeenCalled()
    expect(prisma.payment.findMany).not.toHaveBeenCalled()
    expect(prisma.accountingInvoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { date: { gte: new Date("2026-07-01T00:00:00Z"), lt: new Date("2026-08-01T00:00:00Z") } },
    }))
  })

  it("uses the same tax breakdown as Gestoría, including other VAT and withholding, instead of a stale stored total", async () => {
    authorize()
    vi.mocked(prisma.accountingInvoice.findMany).mockResolvedValue([capture({
      exemptBase: "10.00", base21: "100.00", vat21: "21.00",
      base10: "20.00", vat10: "2.00", base4: "10.00", vat4: "0.40",
      base2: "10.00", vat2: "0.20",
      otherVatTaxes: [{ percentage: 7.5, taxableBase: 100, taxAmount: 7.5 }],
      withholdingTax: "15.00", invoiceTotal: "9999.99",
    })] as any)
    const data = await (await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))).json()
    expect(data.summary.totalExpenses).toBe(266.1)
    expect(data.exportExpenses[0].importe).toBe(266.1)
    expect(data.expenseData[0].total).toBe(266.1)
  })

  it("includes expenses without a shift and counts shift expenses once by accrual date, not again through Shift.currentExpenses", async () => {
    authorize()
    vi.mocked(prisma.shift.findMany).mockResolvedValue([{
      id: "shift", date: new Date("2026-07-02"), shift: "mañana", status: "CERRADO",
      cash: 500, caixaBankAmount: 0, santanderAmount: 0, cashExpense: 5,
      openingFund: 100, closingFund: 80, createdBy: { name: "Empleado" },
      expenses: [{ supplier: "Legacy", amount: 10 }],
      currentExpenses: [{ concept: "No sumar por esta relación", amount: 20 }],
    }] as any)
    vi.mocked(prisma.currentExpense.findMany).mockResolvedValue([
      { id: "shift-expense", shiftId: "shift", accrualDate: new Date("2026-07-02"), amount: 20,
        concept: "Agua", category: { name: "Suministros" }, requester: { name: "Empleado" }, shift: { shift: "mañana" } },
      { id: "extra", shiftId: null, accrualDate: new Date("2026-07-03"), amount: 30,
        concept: "Reparación", category: { name: "Mantenimiento" }, requester: null, shift: null },
    ] as any)
    vi.mocked(prisma.accountingInvoice.findMany).mockResolvedValue([capture()] as any)
    const data = await (await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))).json()
    expect(data.summary).toMatchObject({ totalRevenue: 500, totalExpenses: 171, netProfit: 329 })
    expect(data.expenseSources).toEqual([
      { name: "Caja (histórico)", total: 15 },
      { name: "Gastos corrientes", total: 50 },
      { name: "Facturas de Gestoría", total: 106 },
    ])
    expect(data.exportExpenses).toHaveLength(5)
    expect(data.exportData).toHaveLength(1)
    expect(data.exportData[0].totalGastos).toBe(35)
    expect(data.dailyData.find((day: any) => day.date === "2026-07-03")).toMatchObject({ revenue: 0, expenses: 30 })
    expect(data.dailyData.reduce((total: number, day: any) => total + day.expenses, 0)).toBe(171)
    expect(data.exportExpenses.reduce((total: number, row: any) => total + row.importe, 0)).toBe(171)
    expect(data.expenseData.reduce((total: number, row: any) => total + row.total, 0)).toBe(171)
    const query = vi.mocked(prisma.currentExpense.findMany).mock.calls[0][0]
    expect(query?.where).toEqual({
      accrualDate: { gte: new Date("2026-07-01T00:00:00Z"), lt: new Date("2026-08-01T00:00:00Z") },
      status: { in: ["REGISTERED", "PENDING_AUTHORIZATION", "AUTHORIZED", "PAID", "CLOSED"] },
    })
  })

  it.each([
    [2, 2028, "2028-02-01", "2028-03-01", 29],
    [12, 2026, "2026-12-01", "2027-01-01", 31],
  ])("returns an ordered full calendar for %s/%s with UTC half-open period boundaries", async (month, year, start, end, days) => {
    authorize()
    const data = await (await GET(mockRequest(`http://localhost/api/dashboard?month=${month}&year=${year}`))).json()
    expect(data.dailyData).toHaveLength(days)
    expect(data.dailyData[0].date).toBe(start)
    expect(data.dailyData.at(-1).date).toBe(`${year}-${String(month).padStart(2, "0")}-${days}`)
    expect(prisma.shift.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { date: { gte: new Date(`${start}T00:00:00Z`), lt: new Date(`${end}T00:00:00Z`) } },
    }))
  })

  it.each(["EMPLOYEE", "EMPLEADO", "BAKERY"])("rejects %s without querying financial data", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee", role } } as any)
    expect((await GET(mockRequest("http://localhost/api/dashboard"))).status).toBe(403)
    expect(prisma.shift.findMany).not.toHaveBeenCalled()
    expect(prisma.currentExpense.findMany).not.toHaveBeenCalled()
    expect(prisma.accountingInvoice.findMany).not.toHaveBeenCalled()
  })

  it.each(["month=13&year=2026", "month=0&year=2026", "month=1.5&year=2026", "month=7&year=no"])(
    "rejects invalid period %s before reading the database",
    async (query) => {
      authorize()
      expect((await GET(mockRequest(`http://localhost/api/dashboard?${query}`))).status).toBe(400)
      expect(prisma.shift.findMany).not.toHaveBeenCalled()
      expect(prisma.currentExpense.findMany).not.toHaveBeenCalled()
      expect(prisma.accountingInvoice.findMany).not.toHaveBeenCalled()
    },
  )

  it("does not return a partial snapshot when a financial source fails", async () => {
    authorize()
    vi.mocked(prisma.accountingInvoice.findMany).mockRejectedValue(new Error("private connection details"))
    const response = await GET(mockRequest("http://localhost/api/dashboard?month=7&year=2026"))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: "No se pudo cargar el resumen del mes" })
  })
})
