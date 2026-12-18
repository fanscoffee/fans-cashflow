import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { POST as adjustStock } from "../existencias/ajustes/route"
import { GET as listWaste, POST as registerWaste } from "../mermas/route"
import { POST as reverseWaste } from "../mermas/[wasteId]/reversar/route"
import { GET as listOperations } from "../operaciones/route"
import { GET as listProduction, POST as registerProduction } from "../produccion/route"
import { POST as approveProduction } from "../produccion/[productionId]/aprobar/route"
import { POST as reverseProduction } from "../produccion/[productionId]/reversar/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    shift: { findUnique: vi.fn() }, shiftOperationalReview: { findUnique: vi.fn() },
    product: { findUnique: vi.fn(), findMany: vi.fn() }, recipeVersion: { findFirst: vi.fn() },
    wasteReason: { findUnique: vi.fn(), findMany: vi.fn() },
    stockLocation: { findUnique: vi.fn() },
    inventoryBalance: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    inventoryTransaction: { findUnique: vi.fn(), create: vi.fn() },
    productionEntry: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    wasteEntry: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(), $queryRaw: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const employee = { id: "employee-1", role: "EMPLOYEE" }
const manager = { id: "partner-1", role: "PARTNER" }
const shift = { id: "shift-1", status: "ABIERTO", createdById: employee.id, operationalReview: null }
const item = { id: "cake", status: "Activo", stockControl: "SI", baseUnitCost: "2.5" }
const recipe = {
  id: "recipe-1", tolerancePercentage: 5, calculatedUnitCost: 2.5,
  components: [
    { componentProductId: "flour", quantityPerUnit: 0.5, unitCostSnapshot: 5, componentProduct: { stockControl: "SI" } },
    { componentProductId: "paper", quantityPerUnit: 1, unitCostSnapshot: null, componentProduct: { stockControl: "NO" } },
  ],
}
const production = { shiftId: shift.id, productId: item.id, quantity: 4 }
const waste = { shiftId: shift.id, productId: item.id, quantity: 1, reasonId: "expired" }
const adjust = { productId: item.id, targetQuantity: 10, reason: "Recuento físico" }
const reason = { id: "expired", active: true, code: "CAD", name: "Caducado" }
const productionContext = { params: Promise.resolve({ productionId: "production-1" }) }
const wasteContext = { params: Promise.resolve({ wasteId: "waste-1" }) }

function request(path: string, data?: object) {
  return new NextRequest(`http://localhost/api/inventario/${path}`, { method: data ? "POST" : "GET", body: data && JSON.stringify(data) })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: employee })
  db.shift.findUnique.mockResolvedValue(shift)
  db.$queryRaw.mockResolvedValue([shift])
  db.$transaction.mockImplementation(async (run) => run(db))
  db.product.findUnique.mockResolvedValue(item)
  db.product.findMany.mockResolvedValue([item])
  db.recipeVersion.findFirst.mockResolvedValue(recipe)
  db.wasteReason.findUnique.mockResolvedValue(reason)
  db.wasteReason.findMany.mockResolvedValue([reason])
  db.stockLocation.findUnique.mockResolvedValue({ id: "cafe", active: true })
  db.inventoryBalance.findMany.mockResolvedValue([])
  db.inventoryBalance.updateMany.mockResolvedValue({ count: 1 })
  db.inventoryTransaction.create.mockImplementation(async ({ data }) => ({ id: "transaction-1", ...data }))
  db.productionEntry.create.mockImplementation(async ({ data }) => ({ id: "production-1", ...data }))
  db.wasteEntry.create.mockImplementation(async ({ data }) => ({ id: "waste-1", ...data }))
  db.productionEntry.findMany.mockResolvedValue([])
  db.wasteEntry.findMany.mockResolvedValue([])
})

it.each([
  { role: employee, expected: "REVIEW_REQUIRED", approver: null },
  { role: manager, expected: "APPROVED", approver: manager.id },
])("records actual consumption with frozen costs and sets the review status to $expected", async ({ role, expected, approver }) => {
  auth.mockResolvedValue({ user: role })
  const result = await registerProduction(request("produccion", {
    ...production, deviationReason: " Ajuste de masa ",
    actualConsumptions: [{ componentProductId: "flour", quantity: 2.5 }],
  }))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({
    status: expected, approvedById: approver, deviationReason: "Ajuste de masa", inventoryTransactionId: "transaction-1",
    consumptions: { create: [{ theoreticalQuantity: 2, actualQuantity: 2.5, exceedsTolerance: true }, { theoreticalQuantity: 4, actualQuantity: 4, exceedsTolerance: false }] },
  })
  expect(db.inventoryTransaction.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ type: "PRODUCTION", movements: { create: [
      { productId: "cake", quantity: 4, unitCost: 2.5 }, { productId: "flour", quantity: -2.5, unitCost: 5 },
    ] } }),
  }))
  expect(db.inventoryBalance.updateMany).toHaveBeenCalledWith({
    where: { locationId: "cafe", productId: "flour", quantity: { gte: 2.5 } },
    data: { quantity: { increment: -2.5 } },
  })
})

it("keeps a justified non-stock production off the stock ledger", async () => {
  auth.mockResolvedValue({ user: manager })
  db.product.findUnique.mockResolvedValue({ ...item, stockControl: "NO" })
  db.recipeVersion.findFirst.mockResolvedValue(null)
  const result = await registerProduction(request("produccion", {
    productId: item.id, quantity: 2, exceptionReason: "Producto nuevo", standaloneReason: "Corrección",
    effectiveAt: "2026-10-04T12:00:00Z",
  }))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({ status: "POSTED", exceptionReason: "Producto nuevo", standaloneReason: "Corrección", effectiveAt: "2026-10-04T12:00:00.000Z" })
  expect(db.inventoryTransaction.create).not.toHaveBeenCalled()
})

it.each([
  { product: null, status: 404, error: "Producto no encontrado o inactivo" },
  { product: { ...item, status: "Inactivo" }, status: 404, error: "Producto no encontrado o inactivo" },
  { selectedRecipe: { ...recipe, calculatedUnitCost: null }, status: 409, error: /coste inicializado/ },
  { selectedRecipe: null, status: 400, error: /justificar la producción/ },
  { selectedRecipe: null, fields: { exceptionReason: "Nueva", actualConsumptions: [{ componentProductId: "flour", quantity: 1 }] }, status: 400, error: /sin receta/ },
  { fields: { actualConsumptions: [{ componentProductId: "unknown", quantity: 5 }] }, status: 400, error: /no pertenece a la receta/ },
  { fields: { actualConsumptions: [{ componentProductId: "flour", quantity: 3 }] }, status: 400, error: /justificar la diferencia/ },
  { fields: { allowNegative: true }, status: 403, error: /No autorizado/ },
])("rejects production before posting stock if $error", async ({ product, selectedRecipe, fields, status, error }) => {
  if (product !== undefined) db.product.findUnique.mockResolvedValue(product)
  if (selectedRecipe !== undefined) db.recipeVersion.findFirst.mockResolvedValue(selectedRecipe)
  const result = await registerProduction(request("produccion", { ...production, ...fields }))
  expect(result.status).toBe(status)
  expect((await result.json()).error).toMatch(error)
  expect(db.$transaction).not.toHaveBeenCalled()
})

it.each([
  { role: { id: "baker", role: "BAKERY" }, fields: production, status: 403 },
  { role: employee, fields: { ...production, shiftId: undefined }, status: 403 },
  { role: manager, fields: { ...production, shiftId: undefined }, status: 400 },
  { role: employee, fields: production, storedShift: null, status: 404 },
  { role: employee, fields: production, storedShift: { ...shift, createdById: "other" }, status: 404 },
  { role: employee, fields: production, storedShift: { ...shift, status: "CERRADO" }, status: 409 },
  { role: employee, fields: production, storedShift: { ...shift, operationalReview: { id: "review" } }, status: 409 },
])("requires an authorized open shift, or a manager's reason for standalone production ($status)", async ({ role, fields, storedShift, status }) => {
  auth.mockResolvedValue({ user: role })
  if (storedShift !== undefined) db.shift.findUnique.mockResolvedValue(storedShift)
  expect((await registerProduction(request("produccion", fields))).status).toBe(status)
  expect(db.inventoryTransaction.create).not.toHaveBeenCalled()
})

it.each([
  { lockedShift: [], status: 404 },
  { lockedShift: [{ ...shift, createdById: "other" }], status: 404 },
  { lockedShift: [{ ...shift, status: "CERRADO" }], status: 409 },
  { lockedShift: [shift], existingReview: { id: "review" }, status: 409 },
])("rechecks the shift within the stock transaction ($status)", async ({ lockedShift, existingReview, status }) => {
  db.$queryRaw.mockResolvedValue(lockedShift)
  db.shiftOperationalReview.findUnique.mockResolvedValue(existingReview)
  expect((await registerProduction(request("produccion", production))).status).toBe(status)
  expect(db.$transaction).toHaveBeenCalledOnce()
  expect(db.inventoryTransaction.create).not.toHaveBeenCalled()
  expect(db.productionEntry.create).not.toHaveBeenCalled()
})

it("does not record production if a balance cannot cover consumption or the stock location is inactive", async () => {
  db.inventoryBalance.updateMany.mockResolvedValue({ count: 0 })
  const insufficient = await registerProduction(request("produccion", production))
  expect(insufficient.status).toBe(409)
  expect((await insufficient.json()).error).toMatch(/Stock insuficiente/)
  db.stockLocation.findUnique.mockResolvedValueOnce({ id: "cafe", active: false })
  const inactive = await registerProduction(request("produccion", production))
  expect(inactive.status).toBe(409)
  expect((await inactive.json()).error).toMatch(/ubicación de stock/)
  expect(db.productionEntry.create).not.toHaveBeenCalled()
})

it("requires a note for the miscellaneous waste reason and allows an explicit manager override", async () => {
  auth.mockResolvedValue({ user: manager })
  db.product.findUnique.mockResolvedValue({ ...item, baseUnitCost: null })
  db.wasteReason.findUnique.mockResolvedValue({ ...reason, code: "OTRO", name: "Otro" })
  const standalone = { productId: item.id, reasonId: reason.id, quantity: 3, allowNegative: true, standaloneReason: "Recuento", effectiveAt: "2026-10-04T12:00:00Z" }
  const invalid = await registerWaste(request("mermas", standalone))
  expect(invalid.status).toBe(400)
  expect((await invalid.json()).error).toMatch(/observación es obligatoria/)
  const result = await registerWaste(request("mermas", { ...standalone, notes: "  Producto dañado  " }))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({ notes: "Producto dañado", standaloneReason: "Recuento", inventoryTransactionId: "transaction-1" })
  expect(db.inventoryTransaction.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ type: "WASTE", reason: "Otro: Producto dañado", movements: { create: [{ productId: item.id, quantity: -3, unitCost: null }] } }),
  }))
  expect(db.inventoryBalance.updateMany).not.toHaveBeenCalled()
  expect(db.inventoryBalance.update).toHaveBeenCalledWith(expect.objectContaining({ data: { quantity: { increment: -3 } } }))
})

it("rejects inactive reasons and untracked products, and stores ordinary waste in the shift", async () => {
  db.wasteReason.findUnique.mockResolvedValueOnce({ ...reason, active: false })
  expect((await registerWaste(request("mermas", waste))).status).toBe(404)
  db.product.findUnique.mockResolvedValueOnce({ ...item, stockControl: "NO" })
  expect((await registerWaste(request("mermas", waste))).status).toBe(404)
  expect((await registerWaste(request("mermas", { ...waste, allowNegative: true }))).status).toBe(403)
  expect((await registerWaste(request("mermas", { ...waste, quantity: 0 }))).status).toBe(400)
  const result = await registerWaste(request("mermas", waste))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({ shiftId: shift.id, notes: null, standaloneReason: null, createdById: employee.id })
})

it.each([
  ["produccion", listProduction, db.productionEntry.findMany],
  ["mermas", listWaste, db.wasteEntry.findMany],
  ["operaciones", listOperations, db.productionEntry.findMany],
] as const)("limits %s listing to the employee's shift or to a manager", async (path, handler, findMany) => {
  auth.mockResolvedValueOnce({ user: { id: "baker", role: "BAKERY" } })
  expect((await handler(request(path))).status).toBe(403)
  expect((await handler(request(path))).status).toBe(403)
  db.shift.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...shift, createdById: "other" })
  const ownShift = `${path}?shiftId=shift-1`
  expect((await handler(request(ownShift))).status).toBe(404)
  expect((await handler(request(ownShift))).status).toBe(404)
  expect(findMany).not.toHaveBeenCalled()
  expect((await handler(request(ownShift))).status).toBe(200)
  expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { shiftId: "shift-1" } }))
  auth.mockResolvedValueOnce({ user: manager })
  expect((await handler(request(path))).status).toBe(200)
  expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: path === "operaciones" ? { shiftId: null } : {} }))
})

it.each([
  { balance: null, type: "OPENING_BALANCE", delta: 10 },
  { balance: { quantity: "18" }, type: "PHYSICAL_ADJUSTMENT", delta: -8 },
])("sets the absolute stock target through a $type ledger entry", async ({ balance, type, delta }) => {
  auth.mockResolvedValue({ user: manager })
  db.inventoryBalance.findUnique.mockResolvedValue(balance)
  const result = await adjustStock(request("existencias/ajustes", adjust))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({
    type, locationId: "cafe", reason: adjust.reason, movements: { create: [{ productId: item.id, quantity: delta }] },
  })
})

it("rejects stock adjustments without permission, valid input or a balance change", async () => {
  const req = () => request("existencias/ajustes", adjust)
  expect((await adjustStock(req())).status).toBe(403)
  auth.mockResolvedValue({ user: manager })
  expect((await adjustStock(request("existencias/ajustes", { ...adjust, targetQuantity: -1 }))).status).toBe(400)
  db.product.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...item, status: "Inactivo" }).mockResolvedValueOnce({ ...item, stockControl: "NO" })
  for (let index = 0; index < 3; index++) expect((await adjustStock(req())).status).toBe(404)
  db.inventoryBalance.findUnique.mockResolvedValue({ quantity: "10" })
  expect((await adjustStock(req())).status).toBe(409)
  expect(db.inventoryTransaction.create).not.toHaveBeenCalled()
})

it("approves productions only when pending review and only for a manager", async () => {
  const req = request("produccion/production-1/aprobar", {})
  expect((await approveProduction(req, productionContext)).status).toBe(403)
  auth.mockResolvedValue({ user: manager })
  db.productionEntry.findUnique.mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ status: "POSTED" }).mockResolvedValueOnce({ status: "REVIEW_REQUIRED" })
  expect((await approveProduction(req, productionContext)).status).toBe(404)
  expect((await approveProduction(req, productionContext)).status).toBe(409)
  db.productionEntry.update.mockImplementation(async ({ data }) => data)
  const approved = await approveProduction(req, productionContext)
  expect(await approved.json()).toMatchObject({ status: "APPROVED", approvedById: manager.id })
})

it.each([
  ["produccion/production-1/reversar", reverseProduction, productionContext, db.productionEntry],
  ["mermas/waste-1/reversar", reverseWaste, wasteContext, db.wasteEntry],
] as const)("reverses the stock impact once and protects the recorded history at %s", async (path, handler, context, model) => {
  const reverse = () => handler(request(path, { reason: " Duplicado " }), context)
  expect((await reverse()).status).toBe(403)
  auth.mockResolvedValue({ user: manager })
  expect((await handler(request(path, { reason: " " }), context)).status).toBe(400)
  model.findUnique.mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ status: "REVERSED" })
    .mockResolvedValue({ status: "POSTED", inventoryTransactionId: "original" })
  expect((await reverse()).status).toBe(404)
  expect((await reverse()).status).toBe(409)
  const original = { id: "original", locationId: "cafe", movements: [{ productId: item.id, quantity: "-3", unitCost: "2.5" }] }
  db.inventoryTransaction.findUnique.mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...original, reversal: { id: "already" } }).mockResolvedValue(original)
  expect((await reverse()).status).toBe(404)
  expect((await reverse()).status).toBe(409)
  expect(db.inventoryTransaction.create).not.toHaveBeenCalled()

  model.update.mockImplementation(async ({ data }) => data)
  expect(await (await reverse()).json()).toMatchObject({ status: "REVERSED", reversedById: manager.id })
  expect(db.inventoryTransaction.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      type: "REVERSAL", reversalOfId: original.id, reason: "Duplicado", movements: { create: [{ productId: item.id, quantity: 3, unitCost: 2.5 }] },
    }),
  }))
})
