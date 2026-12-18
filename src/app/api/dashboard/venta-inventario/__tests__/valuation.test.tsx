import { render, screen } from "@testing-library/react"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import SalesInventoryDashboard from "@/components/sales-inventory-dashboard"
import { GET } from "../route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    physicalInventory: { findFirst: vi.fn() },
    shift: { findMany: vi.fn() },
    receiptLine: { findMany: vi.fn() },
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const baseUrl = "http://localhost/api/dashboard/venta-inventario"
const current = { id: "count-oct", countedAt: new Date("2026-10-31T12:00:00Z") }
const previous = { id: "count-sep", countedAt: new Date("2026-09-30T12:00:00Z") }
const item = {
  id: "flour", isSellable: true, appliedRetailPriceExcludingVat: "4", salesToBaseFactor: "0.5",
  baseStockUnit: "kg", purchaseUnit: "saco", salesUnit: "bolsa",
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } })
  db.shift.findMany.mockResolvedValue([{ shiftClose: { netSales: "70" } }, { shiftClose: null }])
})
afterEach(() => vi.unstubAllGlobals())

it("values sales between two physical counts using only known quantities, compatible units and confirmed shifts", async () => {
  db.physicalInventory.findFirst
    .mockResolvedValueOnce({ ...current, lines: [
      { productId: "flour", quantityUnit2: "10", product: item },
      { productId: "sugar", quantityUnit2: "2", product: { ...item, salesUnit: "kg", salesToBaseFactor: null, appliedRetailPriceExcludingVat: "5" } },
      { productId: "milk", quantityUnit2: "9", product: { ...item, salesUnit: "kg", salesToBaseFactor: null } },
      { productId: "invalid-price", quantityUnit2: 1, product: { ...item, appliedRetailPriceExcludingVat: null } },
      { productId: "invalid-sale-unit", quantityUnit2: 1, product: { ...item, salesToBaseFactor: null } },
      { productId: "invalid-receipt-unit", quantityUnit2: 1, product: item },
      { productId: "internal", quantityUnit2: 1, product: { ...item, isSellable: false } },
    ] })
    .mockResolvedValueOnce({ ...previous, lines: [
      { productId: "flour", quantityUnit2: "7" }, { productId: "milk", quantityUnit2: "2" },
    ] })
  db.receiptLine.findMany.mockResolvedValue([
    { productId: "flour", receivedQuantity: 2, product: { ...item, purchaseToBaseFactor: 5 } },
    { productId: "flour", receivedQuantity: 1, product: { ...item, purchaseUnit: "kg" } },
    { productId: "sugar", receivedQuantity: 5, product: { ...item, purchaseUnit: "kg" } },
    { productId: "invalid-receipt-unit", receivedQuantity: 2, product: item },
    { productId: null, product: null },
    { productId: "missing-product", product: null },
  ])
  const fetchDashboard = vi.fn(async (path: string) => GET(new NextRequest(new URL(path, baseUrl))))
  vi.stubGlobal("fetch", fetchDashboard)

  render(<SalesInventoryDashboard month={10} year={2026} />)

  expect(await screen.findByText("79.00 €")).toBeInTheDocument()
  expect(screen.getByText("70.00 €")).toBeInTheDocument()
  expect(screen.getByText("-9.00 €")).toBeInTheDocument()
  expect(screen.getByText("-11.39%")).toBeInTheDocument()
  expect(screen.getByText(/3 producto\(s\) vendible/)).toBeInTheDocument()
  expect(screen.getByText(/1 producto\(s\) tienen un aumento/)).toBeInTheDocument()
  expect(screen.getByText(/1 turno\(s\) cerrado\(s\) no tienen ticket/)).toBeInTheDocument()
  expect(db.shift.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { status: "CERRADO", date: { gte: new Date("2026-10-01"), lt: new Date("2026-11-01") } },
  }))
  expect(db.receiptLine.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ receipt: { receivedAt: { gt: previous.countedAt, lte: current.countedAt } } }),
  }))
})

it.each([
  [null, "No existe un conteo físico registrado para este mes."],
  [{ ...current, lines: [] }, "No existe un conteo físico anterior para comparar."],
])("keeps actual sales visible when a count is missing", async (count, warning) => {
  db.physicalInventory.findFirst.mockResolvedValueOnce(count).mockResolvedValueOnce(null)
  const result = await GET(new NextRequest(baseUrl))

  expect(await result.json()).toMatchObject({
    state: "INCOMPLETE", status: "INCOMPLETO", warnings: [warning],
    counts: { current: count ? { id: current.id, countedAt: current.countedAt.toISOString() } : null, previous: null },
    summary: { actualSales: 70, variance: null, variancePct: null, shiftsWithoutClose: 1 },
  })
  expect(db.receiptLine.findMany).not.toHaveBeenCalled()
})

it("does not compute a percentage when theoretical sales are zero", async () => {
  db.shift.findMany.mockResolvedValue([{ shiftClose: { netSales: "20" } }])
  db.physicalInventory.findFirst.mockResolvedValueOnce({ ...current, lines: [] }).mockResolvedValueOnce({ ...previous, lines: [] })
  db.receiptLine.findMany.mockResolvedValue([])
  const result = await GET(new NextRequest(`${baseUrl}?month=10&year=2026`))
  expect(await result.json()).toMatchObject({
    state: "OK", summary: { theoreticalSales: 0, actualSales: 20, variance: 20, variancePct: null }, warnings: [],
  })
})

it("continues to show a legacy monthly report without counts or theoretical sales", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
    status: "INCOMPLETO", conteos: { actual: null },
    resumen: { actualSales: 12, shiftsConClose: 1, productsValorizados: 0, productsPendientes: 0 },
    warnings: ["Falta el conteo del mes."],
  })))
  render(<SalesInventoryDashboard month={10} year={2026} />)
  expect(await screen.findByText("Falta el conteo del mes.")).toBeInTheDocument()
  expect(screen.getByText("12.00 €")).toBeInTheDocument()
  expect(screen.getByText("— → —")).toBeInTheDocument()
})

it("does not show an empty report when the request fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Sin conexión")))
  render(<SalesInventoryDashboard month={10} year={2026} />)
  expect(await screen.findByText("No se pudo cargar la valoración mensual.")).toBeInTheDocument()
})

it("does not retrieve financial data for an employee without reporting permissions", async () => {
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  const result = await GET(new NextRequest(baseUrl))
  expect(result.status).toBe(403)
  expect(db.shift.findMany).not.toHaveBeenCalled()
})
