import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import PhysicalInventoryPanel from "@/components/inventory/physical-inventory-panel"
import { GET, POST } from "../route"
import { DELETE, PATCH } from "../[id]/route"

const { auth, db, useSession } = vi.hoisted(() => ({
  auth: vi.fn(),
  useSession: vi.fn(),
  db: {
    physicalInventory: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    product: { findMany: vi.fn() }, $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
vi.mock("next-auth/react", () => ({ useSession }))

const url = "http://localhost/api/inventario/inventario-fisico"
const admin = { id: "admin-1", role: "ADMIN" }
const product = { id: "flour", code: "HAR-001", posDescription: "Harina", purchaseUnit: "saco", baseStockUnit: "kg" }
const inventory = { id: "count-1", countedAt: new Date("2026-10-04"), notes: "Conteo inicial", createdBy: { name: "Ana" }, _count: { lines: 1 } }
const line = { productId: product.id, quantityUnit1: 2, quantityUnit2: 50 }
const context = { params: Promise.resolve({ id: inventory.id }) }
const request = (method: string, input?: object, path = "") => new NextRequest(url + path, { method, body: input && JSON.stringify(input) })

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: admin })
  useSession.mockReturnValue({ data: { user: admin } })
  db.$transaction.mockImplementation(async (run) => run(db))
  db.product.findMany.mockResolvedValue([{ id: product.id }])
})
afterEach(() => vi.unstubAllGlobals())

it("registers both units of a count and lets an administrator delete it after confirmation", async () => {
  const user = userEvent.setup()
  let saved: typeof inventory | null = null
  db.physicalInventory.findMany.mockImplementation(async () => saved ? [saved] : [])
  db.physicalInventory.count.mockImplementation(async () => saved ? 1 : 0)
  db.physicalInventory.findFirst.mockImplementation(async () => saved)
  db.physicalInventory.create.mockImplementation(async ({ data }) => {
    saved = { ...inventory, notes: data.notes }
    return saved
  })
  db.physicalInventory.findUnique.mockImplementation(async () => saved)
  db.physicalInventory.delete.mockImplementation(async () => { saved = null })
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const req = new NextRequest(new URL(input, url), { ...init, signal: init?.signal ?? undefined })
    if (input.endsWith("/productos")) return Response.json({ products: [product] })
    if (init?.method === "POST") return POST(req)
    if (init?.method === "DELETE") return DELETE(req, context)
    return GET(req)
  }))
  render(<PhysicalInventoryPanel />)
  await screen.findByText("No hay conteos de inventario registrados.")
  await user.click(screen.getByRole("button", { name: "+ Nuevo conteo" }))
  const quantityPurchase = await screen.findByRole("spinbutton", { name: "Cantidad compra HAR-001" })
  const quantityBase = screen.getByRole("spinbutton", { name: "Cantidad base HAR-001" })
  fireEvent.change(quantityPurchase, { target: { value: "" } })
  fireEvent.change(quantityBase, { target: { value: "" } })
  const save = screen.getByRole("button", { name: "Guardar conteo" })
  await user.click(save)
  expect(await screen.findByText("Debe ingresar al menos una cantidad")).toBeInTheDocument()
  expect(db.physicalInventory.create).not.toHaveBeenCalled()
  fireEvent.change(quantityPurchase, { target: { value: "2" } })
  fireEvent.change(quantityBase, { target: { value: "50" } })
  fireEvent.change(screen.getByPlaceholderText("Observaciones opcionales..."), { target: { value: "Octubre" } })
  await user.click(save)

  expect(await screen.findByText("Inventario registrado correctamente")).toBeInTheDocument()
  expect(await screen.findByText("Octubre")).toBeInTheDocument()
  expect(db.physicalInventory.create).toHaveBeenCalledWith(expect.objectContaining({
    data: { createdById: admin.id, notes: "Octubre", lines: { create: [line] } },
  }))
  const remove = screen.getByRole("button", { name: "Eliminar" })
  await user.click(remove)
  expect(db.physicalInventory.delete).not.toHaveBeenCalled()
  await user.click(remove)
  expect(await screen.findByText("Inventario eliminado")).toBeInTheDocument()
  expect(await screen.findByText("No hay conteos de inventario registrados.")).toBeInTheDocument()
  expect(db.physicalInventory.delete).toHaveBeenCalledWith({ where: { id: inventory.id } })
})

it.each([
  ["?page=2&pageSize=500", 2, 100],
  ["?page=invalid&pageSize=2.5", 1, 20],
] as const)("returns sane pagination for %s", async (query, page, pageSize) => {
  db.physicalInventory.findMany.mockResolvedValue([inventory])
  db.physicalInventory.count.mockResolvedValue(101)
  expect(await (await GET(request("GET", undefined, query))).json()).toMatchObject({ page, pageSize, total: 101, inventories: [{ id: inventory.id }] })
  expect(db.physicalInventory.findMany).toHaveBeenCalledWith(expect.objectContaining({
    skip: (page - 1) * pageSize, take: pageSize, orderBy: { countedAt: "desc" },
  }))
})

it("rejects duplicate counts, invalid lines and products that are no longer active", async () => {
  const create = (lines = [line]) => POST(request("POST", { lines }))
  db.physicalInventory.findFirst.mockResolvedValueOnce(inventory)
  const duplicate = await create()
  expect(duplicate.status).toBe(400)
  expect((await duplicate.json()).error).toMatch(/Ya existe un conteo/)
  expect((await create([{ ...line, quantityUnit2: -1 }])).status).toBe(400)
  db.product.findMany.mockResolvedValueOnce([])
  const inactive = await create()
  expect(inactive.status).toBe(400)
  expect((await inactive.json()).error).toBe("Productos no válidos: flour")
  expect(db.physicalInventory.create).not.toHaveBeenCalled()
  db.$transaction.mockRejectedValueOnce(new Error("Sin conexión"))
  expect((await create()).status).toBe(500)
})

it("allows historical products to remain in an edit without letting users add new inactive products", async () => {
  db.physicalInventory.findUnique.mockResolvedValue({ ...inventory, lines: [{ productId: "old" }] })
  const old = { ...line, productId: "old" }
  const update = (lines: typeof line[]) => PATCH(request("PATCH", { lines }, "/count-1"), context)
  expect((await update([line, old, { ...line, productId: "unavailable" }])).status).toBe(400)
  expect(db.physicalInventory.update).not.toHaveBeenCalled()
  db.physicalInventory.update.mockResolvedValue(inventory)
  expect((await update([line, old])).status).toBe(200)
  expect(db.physicalInventory.update).toHaveBeenCalledWith(expect.objectContaining({
    data: { notes: null, lines: { deleteMany: {}, create: [line, old] } },
  }))
})

it("checks permissions before listing, creating or deleting counts", async () => {
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await GET(request("GET"))).status).toBe(403)
  expect((await POST(request("POST", { lines: [line] }))).status).toBe(403)
  expect((await PATCH(request("PATCH", { lines: [line] }, "/count-1"), context)).status).toBe(403)
  auth.mockResolvedValueOnce({ user: { id: "partner-1", role: "PARTNER" } })
  expect((await DELETE(request("DELETE", undefined, "/count-1"), context)).status).toBe(403)
  expect(db.physicalInventory.findMany).not.toHaveBeenCalled()
  expect(db.$transaction).not.toHaveBeenCalled()
  expect(db.physicalInventory.findUnique).not.toHaveBeenCalled()
})
