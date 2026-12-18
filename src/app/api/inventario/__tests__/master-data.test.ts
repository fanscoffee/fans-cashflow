import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { GET as listCatalogs, POST as createCatalog } from "../catalogos/route"
import { GET as listSuppliers, POST as createSupplier } from "../proveedores/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    catalog: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    supplier: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

function request(path: string, body?: object) {
  return new NextRequest(`http://localhost/api/inventario/${path}`, body && { method: "POST", body: JSON.stringify(body) })
}

const supplier = { legalName: "Molino Norte", taxId: "B12345678", iban: "ES0000000000000000000000", status: "Activo" }

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "partner-1", role: "PARTNER" } })
})

it.each([
  ["catalogos", { active: true }],
  ["catalogos?tipo=FAMILIA", { active: true, type: "FAMILIA" }],
  ["catalogos?type=SECCION&tipo=FAMILIA", { active: true, type: "SECCION" }],
])("loads active catalog values with the requested type: %s", async (path, where) => {
  db.catalog.findMany.mockResolvedValue([{ id: "catalog-1", value: "General" }])
  const result = await listCatalogs(request(path))
  expect(await result.json()).toEqual([{ id: "catalog-1", value: "General" }])
  expect(db.catalog.findMany).toHaveBeenCalledWith({ where, orderBy: { value: "asc" } })
})

it.each([
  [{ type: "FAMILIA", value: " Harinas ", codePrefix: "har", description: " Obrador " }, { type: "FAMILIA", value: "Harinas", codePrefix: "HAR", description: "Obrador" }],
  [{ type: "SECCION", value: "General", codePrefix: null }, { type: "SECCION", value: "General", codePrefix: null, description: null }],
  [{ type: "SECCION", value: "General" }, { type: "SECCION", value: "General", codePrefix: null, description: null }],
])("normalizes catalog values when creating %j", async (input, data) => {
  db.catalog.create.mockResolvedValue({ id: "catalog-1", ...data })
  expect((await createCatalog(request("catalogos", input))).status).toBe(201)
  expect(db.catalog.create).toHaveBeenCalledWith({ data })
})

it.each([
  [{ type: "FAMILIA", value: "Harinas" }, "El prefijo de familia debe tener 3 letras mayúsculas"],
  [{ type: "FAMILIA", value: "Harinas", codePrefix: "H2" }, "El prefijo de familia debe tener 3 letras mayúsculas"],
  [{ type: "SECCION", value: "General", codePrefix: "GEN" }, "El prefijo solo aplica a familias"],
])("rejects a prefix that does not match the catalog type", async (input, error) => {
  const result = await createCatalog(request("catalogos", input))
  expect(result.status).toBe(400)
  expect(await result.json()).toEqual({ error })
  expect(db.catalog.create).not.toHaveBeenCalled()
})

it("handles an existing catalog value, a concurrent prefix collision, and unavailable storage", async () => {
  const req = () => request("catalogos", { type: "FAMILIA", value: "Harinas", codePrefix: "HAR" })
  db.catalog.findUnique.mockResolvedValueOnce({ id: "exists" }).mockResolvedValue(null)
  const duplicate = await createCatalog(req())
  expect(duplicate.status).toBe(400)
  expect(await duplicate.json()).toEqual({ error: 'Ya existe el valor "Harinas" en el catálogo "FAMILIA"' })

  db.catalog.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Conflicto", { code: "P2002", clientVersion: "test" }))
  const conflict = await createCatalog(req())
  expect(conflict.status).toBe(400)
  expect(await conflict.json()).toEqual({ error: "Ya existe ese prefijo de familia" })

  db.catalog.create.mockRejectedValueOnce(new Error("Sin conexión"))
  expect((await createCatalog(req())).status).toBe(500)
})

it("filters and paginates suppliers while omitting banking details for employees", async () => {
  auth.mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  db.supplier.findMany.mockResolvedValue([supplier])
  db.supplier.count.mockResolvedValue(101)
  const result = await listSuppliers(request("proveedores?search=Molino&estado=Activo&categoria=Harinas&page=2&pageSize=500"))
  expect(await result.json()).toEqual({ suppliers: [{ ...supplier, iban: null }], total: 101, page: 2, pageSize: 100 })
  expect(db.supplier.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { status: "Activo", serviceCategory: "Harinas", OR: expect.arrayContaining([{ legalName: { contains: "Molino", mode: "insensitive" } }]) },
    skip: 100, take: 100,
  }))
  const defaults = await listSuppliers(request("proveedores?page=1.5&pageSize=invalid"))
  expect(await defaults.json()).toEqual({ suppliers: [supplier], total: 101, page: 1, pageSize: 50 })
})

it("validates the supplier's contact details and creates a normalized record only once", async () => {
  const input = { ...supplier, legalName: " Molino Norte ", contactEmail: " compras@example.test ", minimumOrder: "50" }
  const req = () => request("proveedores", input)
  const invalid = await createSupplier(request("proveedores", { ...input, contactEmail: "invalid" }))
  expect(invalid.status).toBe(400)
  expect(await invalid.json()).toEqual({ error: "Email no válido" })

  db.supplier.findUnique.mockResolvedValueOnce(supplier).mockResolvedValue(null)
  const duplicate = await createSupplier(req())
  expect(duplicate.status).toBe(400)
  expect(await duplicate.json()).toEqual({ error: `Ya existe un proveedor con el CIF/NIF ${supplier.taxId}` })
  db.supplier.create.mockImplementation(async ({ data }) => ({ id: "supplier-1", ...data }))
  const created = await createSupplier(req())
  expect(created.status).toBe(201)
  expect(await created.json()).toEqual({ ...supplier, id: "supplier-1", contactEmail: "compras@example.test", minimumOrder: 50, createdById: "partner-1" })

  db.supplier.create.mockRejectedValueOnce(new Error("Sin conexión"))
  expect((await createSupplier(req())).status).toBe(500)
})

it.each([
  ["catalogos", createCatalog, db.catalog, { type: "SECCION", value: "General" }],
  ["proveedores", createSupplier, db.supplier, supplier],
] as const)("rejects an unauthenticated or unauthorized write to %s before touching storage", async (path, handler, model, input) => {
  auth.mockResolvedValueOnce(null).mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await handler(request(path, input))).status).toBe(401)
  expect((await handler(request(path, input))).status).toBe(403)
  expect(model.findUnique).not.toHaveBeenCalled()
  expect(model.create).not.toHaveBeenCalled()
})
