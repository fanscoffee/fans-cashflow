import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import RecipeManager from "../recipe-manager"

afterEach(() => vi.unstubAllGlobals())

describe("RecipeManager", () => {
  it("renders recipes in the standard inventory table layout", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith("/api/inventario/recetas")) {
        return {
          ok: true,
          json: async () => [{
            id: "recipe-1",
            product: {
              id: "product-1",
              code: "PT-SLD-001",
              posDescription: "Croissant jamón y queso",
              baseStockUnit: "ud",
              fixedRetailPriceIncludingVat: 3.3,
              appliedRetailPriceIncludingVat: 3.3,
              salesVatPercentage: 10,
            },
            versions: [{
              id: "version-1",
              version: 1,
              status: "ACTIVE",
              tolerancePercentage: 5,
              calculatedUnitCost: 1.5,
              costCalculatedAt: "2026-10-01T00:00:00.000Z",
              components: [],
            }],
          }],
        }
      }
      if (url.startsWith("/api/inventario/productos")) return { ok: true, json: async () => ({ products: [], total: 0 }) }
      return { ok: true, json: async () => [] }
    }))

    render(<RecipeManager />)

    const table = await screen.findByRole("table")
    expect(Array.from(table.querySelectorAll("th")).map((header) => header.textContent)).toEqual([
      "Nombre",
      "Coste",
      "Precio",
      "Margen",
      "Acciones",
    ])
    expect(screen.getByText("Croissant jamón y queso")).toBeInTheDocument()
    expect(screen.getByText("1.5000 €")).toBeInTheDocument()
    expect(screen.getByText("3.30 €")).toBeInTheDocument()
    expect(screen.getByText("50.00 %")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Eliminar" })).toBeInTheDocument()
  })
})

const ingredient = { id: "flour", code: "MP-HAR-001", posDescription: "Harina", baseStockUnit: "kg", baseUnitCost: 25, purchaseToBaseFactor: 25, status: "Activo", stockControl: "SI" }
const product = {
  id: "dough", code: "SE-SEM-001", posDescription: "Masa", baseStockUnit: "kg", status: "Activo",
  stockControl: "SI", isSellable: false, isPrepared: true,
}
const recipe = {
  id: "recipe-1", product,
  versions: [{
    id: "version-1", version: 1, status: "DRAFT", tolerancePercentage: 7, calculatedUnitCost: null, costCalculatedAt: null,
    components: [{ id: "ingredient-1", componentProduct: ingredient, quantityPerUnit: 2, unitCostSnapshot: null }],
  }],
}

it("loads later product pages, estimates draft cost, and edits the existing recipe", async () => {
  const user = userEvent.setup()
  const finished = { ...product, code: "PT-SEM-001", isSellable: true, salesVatPercentage: 10, appliedRetailPriceIncludingVat: 4.4 }
  const fetchRecipes = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return Response.json({})
    if (url === "/api/inventario/recetas") return Response.json([{ ...recipe, product: finished }, { ...recipe, id: "empty", product: { ...product, posDescription: "Sin versión" }, versions: [] }])
    if (url.includes("page=2")) return Response.json({ products: [ingredient] })
    if (url.includes("page=1")) return Response.json({ products: [product, { ...ingredient, id: "old", code: "DES-001", status: "Inactivo" }], total: 101 })
    return Response.json([])
  })
  vi.stubGlobal("fetch", fetchRecipes)
  render(<RecipeManager />)

  const row = await screen.findByRole("row", { name: /Masa.*2.0000 € estimado.*4.40 €.*50.00 %/ })
  expect(screen.getByRole("row", { name: /Sin versión.*Pendiente/ })).toBeInTheDocument()
  await user.click(within(row).getByRole("button", { name: "Editar" }))
  expect(screen.getByRole("heading", { name: "Editar receta · PT-SEM-001" })).toBeInTheDocument()
  expect(screen.getByLabelText("Cantidad componente 1")).toHaveValue("2")
  fireEvent.change(screen.getByLabelText("Tolerancia %"), { target: { value: "9" } })
  fireEvent.change(screen.getByLabelText("Cantidad componente 1"), { target: { value: "1,5" } })
  await user.click(screen.getByRole("button", { name: "+ Añadir componente" }))
  await user.click(screen.getByRole("combobox", { name: "Componente 2" }))
  expect(screen.getByRole("option", { name: /MP-HAR-001 Harina/ })).toBeInTheDocument()
  expect(screen.queryByRole("option", { name: /DES-001|SE-SEM-001/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Eliminar componente 2" }))
  await user.click(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText("Receta actualizada")).toBeInTheDocument()

  const [url, init] = fetchRecipes.mock.calls.find(([, request]) => request?.method === "PATCH")!
  expect(url).toBe("/api/inventario/recetas/recipe-1")
  expect(JSON.parse(String(init?.body))).toEqual({
    product: { posDescription: "Masa", fullDescription: "Masa", salesVatPercentage: 10, salePriceIncludingVat: 4.4 },
    tolerancePercentage: 9, components: [{ componentProductId: "flour", quantityPerUnit: 1.5 }],
  })
})

it("cancels the editor and handles a rejected deletion before preserving the production history", async () => {
  const user = userEvent.setup()
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
  const deleteRecipe = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({ preservedHistory: true }))
  let removed = false
  const fetchRecipes = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      const response = deleteRecipe()
      removed = response.ok
      return response
    }
    if (url === "/api/inventario/recetas") return Response.json(removed ? [] : [recipe])
    if (url === "/api/inventario/catalogos") return Response.json([])
    return Response.json({})
  })
  vi.stubGlobal("confirm", confirm)
  vi.stubGlobal("fetch", fetchRecipes)
  render(<RecipeManager />)
  await screen.findByText("Masa")
  await user.click(screen.getByRole("button", { name: "+ Nueva receta" }))
  expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled()
  await user.click(screen.getAllByRole("button", { name: "Cancelar" })[0])

  const remove = screen.getByRole("button", { name: "Eliminar" })
  await user.click(remove)
  expect(deleteRecipe).not.toHaveBeenCalled()
  await user.click(remove)
  expect(await screen.findByText("No se pudo eliminar la receta")).toBeInTheDocument()
  await user.click(remove)
  expect(await screen.findByText("Receta eliminada; historial de producción conservado")).toBeInTheDocument()
  expect(await screen.findByText("No hay recetas registradas.")).toBeInTheDocument()
  expect(fetchRecipes).toHaveBeenCalledWith("/api/inventario/recetas/recipe-1", { method: "DELETE" })
})

it.each([
  ["/api/inventario/recetas", "No se pudieron cargar las recetas"],
  ["/api/inventario/productos?page=1&pageSize=100", "No se pudieron cargar los productos"],
  ["/api/inventario/productos?page=2&pageSize=100", "No se pudieron cargar todos los productos"],
  ["/api/inventario/catalogos", "No se pudieron cargar los catálogos"],
])("reports which request failed when loading the editor data", async (failed, message) => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === failed) return Response.json({}, { status: 500 })
    return Response.json(url.includes("/productos") ? { products: [ingredient], total: 101 } : [])
  }))
  render(<RecipeManager />)
  expect(await screen.findByText(message)).toBeInTheDocument()
})
