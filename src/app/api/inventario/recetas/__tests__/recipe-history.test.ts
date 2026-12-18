import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { GET, POST } from "../route"
import { DELETE, PATCH } from "../[versionId]/route"
import { POST as initializeCost } from "../[versionId]/calcular-coste/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    recipe: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), update: vi.fn(), delete: vi.fn() },
    recipeVersion: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
    recipeComponent: { deleteMany: vi.fn(), update: vi.fn() },
    product: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    catalog: { findFirst: vi.fn() }, productionEntry: { count: vi.fn() }, $transaction: vi.fn(), $queryRaw: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const finished = { id: "cake", isSellable: true, status: "Activo", stockControl: "SI", pricingMethod: "FIJO", salesVatPercentage: 10, fixedRetailPriceIncludingVat: 4.4 }
const component = { id: "flour", code: "MP-HAR-001", baseUnitCost: 25, purchaseToBaseFactor: 25, status: "Activo", stockControl: "SI" }
const components = [{ componentProductId: component.id, quantityPerUnit: 2 }]
const version = { id: "version-1", version: 1, status: "ACTIVE" }
const recipe = { id: "recipe-1", productId: finished.id, product: finished, versions: [version] }
const cost = {
  ...version, recipeId: recipe.id, recipe, calculatedUnitCost: null,
  components: [{ ...components[0], componentProduct: component }],
}
const edit = {
  product: { posDescription: "Tarta", fullDescription: "Tarta de manzana", salesVatPercentage: "10", salePriceIncludingVat: "4,40" },
  tolerancePercentage: 5, components: [{ ...components[0], quantityPerUnit: "2,00" }],
}
const newRecipe = {
  ...edit, mode: "NEW_RECIPE", activate: true,
  product: {
    ...edit.product, itemType: "PT", family: "Tartas", section: "General", baseStockUnit: "ud", vatCode: "RD10",
    valuationMethod: "PMP", batchControl: "SI", salesUnit: "ud", salesToBaseFactor: 1, minimumStock: "1,5",
    maximumStock: 20, reorderPoint: 10, storageConditions: "Refrigerar", shelfLifeDays: 2, subfamily: "Fruta",
    eanBarcode: "8412345678901", presentationFormat: "Unidad", location: "Vitrina", abcClass: "A", allergens: "Gluten", notes: "Rotación diaria",
    standardWastePercentage: null,
  },
}
const url = "http://localhost/api/inventario/recetas"
const recipeContext = { params: Promise.resolve({ versionId: recipe.id }) }
const versionContext = { params: Promise.resolve({ versionId: version.id }) }
const request = (method: string, data?: object, path = "") => new NextRequest(url + path, { method, body: data && JSON.stringify(data) })

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "partner-1", role: "PARTNER" } })
  db.$transaction.mockImplementation(async (run) => run(db))
  db.recipe.findUnique.mockResolvedValue(recipe)
  db.recipe.upsert.mockResolvedValue(recipe)
  db.product.findMany.mockImplementation(async ({ where }) => {
    if (!where.id) return []
    return [finished, component].filter(({ id }) => where.id.in.includes(id))
  })
  db.recipeVersion.findUnique.mockResolvedValue(cost)
  db.recipeVersion.findMany.mockResolvedValue([])
  db.recipeVersion.create.mockImplementation(async ({ data }) => ({ id: "version-2", recipeId: recipe.id, ...data }))
  db.recipeVersion.update.mockImplementation(async ({ where, data }) => ({ id: where.id, ...data }))
  db.productionEntry.count.mockResolvedValue(0)
  db.catalog.findFirst.mockResolvedValue({ value: "Tartas", codePrefix: "TAR" })
  db.product.create.mockResolvedValue(finished)
})

it("lists non-deleted recipes only for inventory managers and creates versions without altering the active one", async () => {
  auth.mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await GET(request("GET"))).status).toBe(403)
  db.recipe.findMany.mockResolvedValue([recipe])
  expect(await (await GET(request("GET"))).json()).toEqual([recipe])
  expect(db.recipe.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { deletedAt: null } }))
  const created = await POST(request("POST", { productId: finished.id, components }))
  expect(created.status).toBe(201)
  expect(await created.json()).toMatchObject({ version: 2, tolerancePercentage: 5, components: { create: components } })
  expect(db.recipeVersion.update).not.toHaveBeenCalled()
})

it("creates and activates a new priced product in one transaction after retrying a duplicate code", async () => {
  db.product.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Conflicto de código", { code: "P2002", clientVersion: "test" }))
  db.recipeVersion.findUnique.mockResolvedValue({ ...cost, id: "version-2", status: "DRAFT" })
  const created = await POST(request("POST", newRecipe))
  expect(created.status).toBe(201)
  expect(await created.json()).toMatchObject({ id: "version-2", status: "ACTIVE", calculatedUnitCost: 2 })
  expect(db.$transaction).toHaveBeenCalledTimes(2)
  expect(db.product.create).toHaveBeenLastCalledWith(expect.objectContaining({
    data: expect.objectContaining({ code: "PT-TAR-001", minimumStock: 1.5, standardWastePercentage: null, salesUnit: "ud", fixedRetailPriceIncludingVat: 4.4 }),
  }))
  expect(db.recipeComponent.update).toHaveBeenCalledWith(expect.objectContaining({ data: { unitCostSnapshot: 1 } }))
})

it.each([
  { history: 3, current: "ACTIVE", target: "version-2" },
  { history: 0, current: "DRAFT", target: "version-1" },
])("preserves produced versions while editing and reuses an untouched draft ($history productions)", async ({ history, current, target }) => {
  db.recipe.findUnique.mockResolvedValue({ ...recipe, versions: [{ ...version, status: current }] })
  db.productionEntry.count.mockResolvedValue(history)
  db.recipeVersion.findUnique.mockResolvedValue({ ...cost, id: target })
  const result = await PATCH(request("PATCH", edit, "/recipe-1"), recipeContext)
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({ id: target, calculatedUnitCost: 2 })
  expect(db.product.update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: finished.id }, data: expect.objectContaining({ pricingMethod: "FIJO", fixedRetailPriceIncludingVat: 4.4, salesVatPercentage: 10 }),
  }))
  if (history) {
    expect(db.recipeVersion.update).toHaveBeenCalledWith({ where: { id: version.id }, data: { status: "SUPERSEDED", effectiveTo: expect.any(Date) } })
    expect(db.recipeComponent.deleteMany).not.toHaveBeenCalled()
    expect(db.recipeVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ version: 2, status: "ACTIVE", components: { create: components } }),
    }))
  } else {
    expect(db.recipeComponent.deleteMany).toHaveBeenCalledWith({ where: { recipeVersionId: version.id } })
    expect(db.recipeVersion.create).not.toHaveBeenCalled()
  }
})

it("rejects duplicated, untracked and circular recipe components", async () => {
  const update = (selectedComponents = components) => PATCH(request("PATCH", { ...edit, components: selectedComponents }, "/recipe-1"), recipeContext)
  const duplicate = await update([...components, ...components])
  expect(duplicate.status).toBe(400)
  expect((await duplicate.json()).error).toMatch(/repetir un componente/)
  const self = await update([{ ...components[0], componentProductId: finished.id }])
  expect(self.status).toBe(400)
  expect((await self.json()).error).toMatch(/contenerse a sí mismo/)
  db.product.findMany.mockResolvedValueOnce([finished, { ...component, stockControl: "NO" }])
  const untracked = await update()
  expect(untracked.status).toBe(400)
  expect((await untracked.json()).error).toMatch(/activos y controlar stock/)
  db.recipeVersion.findMany.mockResolvedValueOnce([{ recipe: { productId: component.id }, components: [{ componentProductId: finished.id }] }])
  const cycle = await update()
  expect(cycle.status).toBe(400)
  expect((await cycle.json()).error).toMatch(/referencia circular/)
  expect(db.$transaction).not.toHaveBeenCalled()
})

it("does not edit a recipe without a sale price, without versions or without permission", async () => {
  const update = (input: object) => PATCH(request("PATCH", input, "/recipe-1"), recipeContext)
  auth.mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await update(edit)).status).toBe(403)
  expect((await update({ ...edit, product: { ...edit.product, salePriceIncludingVat: "" } })).status).toBe(400)
  expect((await update({ ...edit, components: [] })).status).toBe(400)
  db.recipe.findUnique.mockResolvedValueOnce({ ...recipe, versions: [] })
  expect((await update(edit)).status).toBe(409)
  db.recipe.findUnique.mockResolvedValueOnce({ ...recipe, deletedAt: new Date() })
  expect((await update(edit)).status).toBe(404)
  expect(db.product.update).not.toHaveBeenCalled()
})

it.each([{ history: 0, preserves: false }, { history: 2, preserves: true }])("removes the recipe but retains the product and any historical versions ($history productions)", async ({ history, preserves }) => {
  db.productionEntry.count.mockResolvedValue(history)
  const result = await DELETE(request("DELETE", undefined, "/recipe-1"), recipeContext)
  expect(await result.json()).toEqual({ deleted: true, preservedHistory: preserves })
  expect(db.product.update).toHaveBeenCalledWith({ where: { id: finished.id }, data: { hasRecipe: false } })
  if (preserves) {
    expect(db.recipe.update).toHaveBeenCalledWith({ where: { id: recipe.id }, data: { deletedAt: expect.any(Date) } })
    expect(db.recipeVersion.deleteMany).not.toHaveBeenCalled()
  } else expect(db.recipeVersion.deleteMany).toHaveBeenCalledWith({ where: { recipeId: recipe.id } })
})

it("initializes a legacy active recipe only while its cost is unset and there is no production history", async () => {
  const initialize = () => initializeCost(request("POST", undefined, "/version-1/calcular-coste"), versionContext)
  db.recipeVersion.findUnique.mockResolvedValueOnce({ ...cost, status: "DRAFT" })
  expect((await initialize()).status).toBe(409)
  db.recipeVersion.findUnique.mockResolvedValueOnce({ ...cost, calculatedUnitCost: 1 })
  expect((await initialize()).status).toBe(409)
  db.productionEntry.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1)
  expect((await initialize()).status).toBe(409)
  expect(db.recipeComponent.update).not.toHaveBeenCalled()

  const result = await initialize()
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({ id: version.id, calculatedUnitCost: 2 })
  expect(db.recipeComponent.update).toHaveBeenCalledWith(expect.objectContaining({ data: { unitCostSnapshot: 1 } }))
})
