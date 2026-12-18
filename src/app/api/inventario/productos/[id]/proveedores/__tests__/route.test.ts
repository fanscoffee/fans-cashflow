import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { DELETE, GET, PATCH, POST } from "../route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    product: { findUnique: vi.fn() },
    supplier: { findUnique: vi.fn() },
    supplierProduct: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const context = { params: Promise.resolve({ id: "product-1" }) }
const relation = { id: "relation-1", productId: "product-1", supplierId: "supplier-1", isPrimary: true }
const url = "http://localhost/api/inventario/productos/product-1/proveedores"

function request(method = "GET", data?: object, query = "") {
  return new NextRequest(url + query, {
    method, body: data === undefined ? undefined : JSON.stringify(data), headers: { "Content-Type": "application/json" },
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "partner-1", role: "PARTNER" } })
  db.product.findUnique.mockResolvedValue({ id: relation.productId })
  db.supplier.findUnique.mockResolvedValue({ id: relation.supplierId, status: "Activo" })
  db.supplierProduct.findFirst.mockResolvedValue(relation)
  db.$transaction.mockImplementation(async (run) => run(db))
})

it("lists suppliers with the primary relation first and returns 404 for an unknown product", async () => {
  db.supplierProduct.findMany.mockResolvedValue([relation])
  expect(await (await GET(request(), context)).json()).toEqual([relation])
  expect(db.supplierProduct.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { productId: relation.productId }, orderBy: { isPrimary: "desc" },
  }))
  db.product.findUnique.mockResolvedValueOnce(null)
  expect((await GET(request(), context)).status).toBe(404)
})

it.each([
  [{ supplierId: "supplier-1" }, {
    supplierReference: null, purchasePriceExcludingVat: null, deliveryLeadTimeDays: null, minimumOrder: null, isPrimary: false, active: true,
  }],
  [{ supplierId: "supplier-1", supplierReference: " REF ", purchasePriceExcludingVat: "14.50", deliveryLeadTimeDays: "2", minimumOrder: "0", isPrimary: true, active: false }, {
    supplierReference: "REF", purchasePriceExcludingVat: 14.5, deliveryLeadTimeDays: 2, minimumOrder: 0, isPrimary: true, active: false,
  }],
])("creates the relation with normalized purchase terms: %j", async (input, terms) => {
  db.supplierProduct.create.mockImplementation(async ({ data }) => ({ ...data, id: relation.id }))
  const response = await POST(request("POST", input), context)
  expect(response.status).toBe(201)
  expect(await response.json()).toEqual({ id: relation.id, productId: relation.productId, supplierId: relation.supplierId, ...terms })
  if (terms.isPrimary) {
    expect(db.supplierProduct.updateMany).toHaveBeenCalledWith({
      where: { productId: relation.productId, isPrimary: true }, data: { isPrimary: false },
    })
  } else expect(db.supplierProduct.updateMany).not.toHaveBeenCalled()
})

it.each([
  { product: null, status: 404, error: "Producto no encontrado" },
  { supplier: null, status: 409, error: "Proveedor no disponible" },
  { supplier: { status: "Inactivo" }, status: 409, error: "Proveedor no disponible" },
  { existing: relation, status: 400, error: "Este proveedor ya está asignado a este producto" },
])("does not persist invalid assignments: $error", async ({ product, supplier, existing, status, error }) => {
  if (product === null) db.product.findUnique.mockResolvedValueOnce(null)
  if (supplier !== undefined) db.supplier.findUnique.mockResolvedValueOnce(supplier)
  if (existing) db.supplierProduct.findUnique.mockResolvedValueOnce(existing)
  const response = await POST(request("POST", { supplierId: relation.supplierId }), context)
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual({ error })
  expect(db.$transaction).not.toHaveBeenCalled()
})

it("updates only the requested fields and clears other primary flags for the same product", async () => {
  db.supplierProduct.update.mockImplementation(async ({ data }) => ({ ...relation, ...data }))
  const response = await PATCH(request("PATCH", {
    relationId: relation.id, isPrimary: true, purchasePriceExcludingVat: "0", deliveryLeadTimeDays: 2,
    minimumOrder: "15", supplierReference: "", active: false,
  }), context)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    ...relation, purchasePriceExcludingVat: 0, deliveryLeadTimeDays: 2, minimumOrder: 15, supplierReference: null, active: false,
  })
  expect(db.supplierProduct.updateMany).toHaveBeenCalledWith({
    where: { productId: relation.productId, isPrimary: true, id: { not: relation.id } }, data: { isPrimary: false },
  })

  const partial = await PATCH(request("PATCH", { relationId: relation.id, deliveryLeadTimeDays: null, supplierReference: "L-12", isPrimary: false }), context)
  expect(partial.status).toBe(200)
  expect(db.supplierProduct.update).toHaveBeenLastCalledWith(expect.objectContaining({
    data: { supplierReference: "L-12", isPrimary: false },
  }))
})

it.each([
  [undefined, "?relationId=relation-1"],
  [{ supplierId: "supplier-1" }, ""],
])("removes the relation found within the requested product", async (body, query) => {
  db.supplierProduct.findUnique.mockResolvedValueOnce(relation)
  const response = await DELETE(request("DELETE", body, query), context)
  expect(await response.json()).toEqual({ ok: true })
  expect(db.supplierProduct.delete).toHaveBeenCalledWith({ where: { id: relation.id } })
  if (body) expect(db.supplierProduct.findUnique).toHaveBeenCalledWith(expect.objectContaining({
    where: { supplierId_productId: { supplierId: relation.supplierId, productId: relation.productId } },
  }))
  else expect(db.supplierProduct.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { productId: relation.productId, id: relation.id },
  }))
})

it("does not update or remove a relation that belongs to another product", async () => {
  db.supplierProduct.findFirst.mockResolvedValue(null)
  expect((await PATCH(request("PATCH", { relationId: "foreign", isPrimary: true }), context)).status).toBe(404)
  expect((await DELETE(request("DELETE", undefined, "?relationId=foreign"), context)).status).toBe(404)
  expect((await DELETE(request("DELETE", { supplierId: "unknown" }), context)).status).toBe(404)
  expect(db.supplierProduct.update).not.toHaveBeenCalled()
  expect(db.supplierProduct.delete).not.toHaveBeenCalled()
})

const mutations = [
  { method: "POST", handler: POST, valid: { supplierId: "supplier-1" }, invalid: { supplierId: "supplier-1", minimumOrder: -1 }, operation: db.supplierProduct.create },
  { method: "PATCH", handler: PATCH, valid: { relationId: "relation-1" }, invalid: { relationId: "relation-1", isPrimary: "true" }, operation: db.supplierProduct.update },
  { method: "DELETE", handler: DELETE, valid: { supplierId: "supplier-1" }, invalid: {}, operation: db.supplierProduct.delete },
]

it.each(mutations)("$method rejects an employee and invalid input before writing", async ({ method, handler, invalid, valid, operation }) => {
  auth.mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await handler(request(method, valid), context)).status).toBe(403)
  expect((await handler(request(method, invalid), context)).status).toBe(400)
  expect(operation).not.toHaveBeenCalled()
})

it.each(mutations)("$method reports a persistence failure", async ({ method, handler, valid, operation }) => {
  db.supplierProduct.findUnique
    .mockResolvedValueOnce(method === "DELETE" ? relation : null)
  operation.mockRejectedValueOnce(new Error("No disponible"))
  const response = await handler(request(method, valid), context)
  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({ error: "No disponible" })
})
