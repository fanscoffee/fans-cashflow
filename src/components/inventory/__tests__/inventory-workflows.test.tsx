import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import InventoryPage from "../inventory-page"

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { role: "ADMIN" } } }),
}))

const productsUrl = "/api/inventario/productos"
const product = {
  id: "product-1", code: "RV-HAR-001", posDescription: "Harina", fullDescription: "Harina integral",
  itemType: "RV", family: "Harinas", section: "General", baseStockUnit: "kg", purchaseUnit: "saco",
  isPurchasable: true, isSellable: true, isPrepared: false, hasRecipe: false,
  vatCode: "RD10", purchaseVatPercentage: 10, salesVatPercentage: 10, pricingMethod: "FIJO",
  appliedRetailPriceIncludingVat: 3.3, stockControl: "SI", valuationMethod: "PMP", batchControl: "NO",
  status: "Activo", suppliers: [],
}
const catalogValues: Record<string, string[]> = {
  TIPO_ARTICULO: ["RV", "PT"], FAMILIA: ["Harinas", "Panadería"], SECCION: ["General"],
  UNIDAD_MEDIDA: ["kg", "saco"], CODIGO_IVA: ["RD10"], METODO_PRECIO: ["FIJO", "MARGEN"],
  SI_NO: ["SI", "NO"], VALORACION: ["PMP"], ESTADO: ["Activo", "Inactivo"], CLASE_ABC: ["A"],
}

function setupInventory(mutate: (path: string, init: RequestInit) => Response) {
  let items = [product]
  const fetchInventory = vi.fn(async (input: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(input, "http://localhost")
    if (init?.method) {
      const response = mutate(pathname, init)
      if (response.ok && init.method === "DELETE") items = []
      if (response.ok && init.method === "PATCH") items = items.map((item) => ({ ...item, ...JSON.parse(String(init.body)) }))
      return response
    }
    if (pathname === productsUrl && searchParams.has("page")) return Response.json({ products: items, total: items.length })
    if (pathname === `${productsUrl}/codigo`) {
      if (searchParams.get("family") === "Panadería") return Response.json({}, { status: 409 })
      return Response.json({ code: "RV-HAR-002" })
    }
    if (pathname === `${productsUrl}/duplicados`) return Response.json({ products: [product] })
    if (pathname === `${productsUrl}/product-1/proveedores`) return Response.json([])
    if (pathname === "/api/inventario/catalogos") {
      const type = searchParams.get("type") || ""
      return Response.json((catalogValues[type] || []).map((value) => ({ id: `${type}:${value}`, type, value, codePrefix: type === "FAMILIA" ? "HAR" : null })))
    }
    if (pathname === "/api/inventario/proveedores") return Response.json({ suppliers: [], total: 0 })
    if (pathname === "/api/inventario/recepciones") return Response.json({ receipts: [], page: 1, total: 0 })
    if (pathname === "/api/inventario/inventario-fisico") return Response.json({ inventories: [], page: 1, total: 0 })
    if (pathname === "/api/inventario/recetas") return Response.json([])
    throw new Error(`Llamada inesperada: ${input}`)
  })
  vi.stubGlobal("fetch", fetchInventory)
  return fetchInventory
}

function fill(name: string, value: string) {
  fireEvent.change(document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!, { target: { value } })
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

it("blocks duplicate creation until confirmed, validates pricing, and retries a server rejection", async () => {
  const user = userEvent.setup()
  const mutate = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({ id: "product-2" }, { status: 201 }))
  const requests = setupInventory(mutate)
  render(<InventoryPage />)
  await screen.findByText("Harina")
  await user.click(screen.getByRole("button", { name: "+ Nuevo producto" }))
  for (const section of ["Clasificación", "Unidades de medida", "Costes", "Fiscal y precios", "Control de inventario", "Trazabilidad y estado"]) {
    await user.click(screen.getByRole("button", { name: section }))
  }
  const create = screen.getByRole("button", { name: "Crear producto" })
  await screen.findByRole("option", { name: "PT" })
  await user.selectOptions(screen.getByLabelText("Tipo de artículo *"), "PT")
  expect(screen.getByText(/El coste se calculará automáticamente/)).toBeInTheDocument()
  expect(screen.getByLabelText("Coste de receta sin IVA (€)")).toHaveAttribute("readonly")
  await user.selectOptions(screen.getByLabelText("Tipo de artículo *"), "RV")
  const family = screen.getByLabelText("Familia *")
  await user.selectOptions(family, "Panadería")
  expect(await screen.findByText("No se pudo generar el código")).toBeInTheDocument()
  await user.selectOptions(family, "Harinas")
  expect(await screen.findByDisplayValue("RV-HAR-002")).toBeInTheDocument()
  await user.click(create)
  expect(await screen.findByText("La descripción TPV es obligatoria")).toBeInTheDocument()
  expect(screen.getByText("La UM base es obligatoria")).toBeInTheDocument()
  expect(screen.getByText("Método de valoración obligatorio")).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText("Sección *"), "General")
  await user.selectOptions(screen.getByLabelText("UM base stock *"), "kg")
  await user.selectOptions(screen.getByLabelText("UM compra"), "saco")
  await user.selectOptions(screen.getByLabelText("UM venta"), "kg")
  await user.selectOptions(screen.getByLabelText("Código IVA *"), "RD10")
  await user.selectOptions(screen.getByLabelText("Método valoración *"), "PMP")
  await user.selectOptions(screen.getByLabelText("Clase ABC"), "A")
  fill("posDescription", "Harina fina")
  fill("fullDescription", "Harina fina de trigo")
  fill("eanBarcode", "8412345678901")
  fill("baseUnitCost", "20")
  fill("purchaseToBaseFactor", "10")
  fill("purchaseVatPercentage", "10")
  await user.click(create)
  expect(await screen.findByText("El margen objetivo es obligatorio")).toBeInTheDocument()
  expect(screen.getByText("El IVA de venta es obligatorio")).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText("Método precio *"), "FIJO")
  await user.click(create)
  expect(await screen.findByText("El PVP fijo es obligatorio")).toBeInTheDocument()
  fill("appliedRetailPriceIncludingVat", "3.30")
  fill("salesVatPercentage", "10")

  expect(await screen.findByText("Posibles productos duplicados:")).toBeInTheDocument()
  expect(requests).toHaveBeenCalledWith(
    `${productsUrl}/duplicados?posDescription=Harina+fina&fullDescription=Harina+fina+de+trigo&eanBarcode=8412345678901`,
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  )
  await user.click(create)
  expect(await screen.findByText("Revisa los productos encontrados y confirma para continuar")).toBeInTheDocument()
  expect(mutate).not.toHaveBeenCalled()
  await user.click(screen.getByRole("checkbox", { name: /He revisado los productos/ }))
  await user.click(create)
  expect(await screen.findByText("Error al crear el producto")).toBeInTheDocument()
  expect(screen.getByDisplayValue("Harina fina")).toBeInTheDocument()
  await user.click(create)

  expect(await screen.findByRole("status")).toHaveTextContent("Producto creado correctamente")
  const [path, init] = mutate.mock.calls[1]
  expect(path).toBe(productsUrl)
  expect(init.method).toBe("POST")
  expect(JSON.parse(init.body)).toMatchObject({
    code: "RV-HAR-002", itemType: "RV", posDescription: "Harina fina", isPurchasable: true, isSellable: true,
    confirmDuplicate: true, baseUnitCost: 20, appliedRetailPriceExcludingVat: 3, costIncludingVat: 22,
  })
})

it("keeps the existing classification during an edit and lets a permitted user delete the updated product", async () => {
  const user = userEvent.setup()
  const mutate = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({}))
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({}))
  setupInventory(mutate)
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  render(<InventoryPage canDeleteProductsAndSuppliers />)

  await user.click(await screen.findByRole("button", { name: "Acciones" }))
  await user.click(screen.getByRole("button", { name: "Editar" }))
  expect(screen.getByRole("heading", { name: `Editar: ${product.code}` })).toBeInTheDocument()
  expect(screen.getByDisplayValue(product.code)).toHaveAttribute("readonly")
  await user.click(screen.getByRole("button", { name: "Clasificación" }))
  expect(screen.getByLabelText("Tipo de artículo *")).toBeDisabled()
  expect(screen.getByLabelText("Familia *")).toBeDisabled()
  fireEvent.change(screen.getByDisplayValue("Harina"), { target: { value: "Harina revisada" } })
  const update = screen.getByRole("button", { name: "Actualizar" })
  await user.click(update)
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al actualizar el producto")
  await user.click(update)

  expect(await screen.findByRole("status")).toHaveTextContent("Producto actualizado correctamente")
  const row = (await screen.findByText("Harina revisada")).closest("tr")!
  const remove = async () => {
    await user.click(within(row).getByRole("button", { name: "Acciones" }))
    await user.click(screen.getByRole("button", { name: "Eliminar" }))
  }
  await remove()
  expect(mutate).toHaveBeenCalledTimes(2)
  await remove()
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al eliminar el producto")
  await remove()
  expect(await screen.findByRole("status")).toHaveTextContent("Producto eliminado")
  await waitFor(() => expect(screen.queryByText("Harina revisada")).not.toBeInTheDocument())
  const [path, init] = mutate.mock.calls[1]
  expect(path).toBe(`${productsUrl}/product-1`)
  expect(init.method).toBe("PATCH")
  expect(JSON.parse(init.body)).toMatchObject({ posDescription: "Harina revisada", itemType: "RV", family: "Harinas" })
  expect(JSON.parse(init.body)).not.toHaveProperty("confirmDuplicate")
})

it.each([
  ["Catálogos", "Gestión de catálogos"], ["Proveedores", "Gestión de proveedores"],
  ["Recepciones", "Recepciones de Inventario"], ["Inventario Físico", "Inventario Físico"],
  ["Recetas", "Gestión de recetas"], ["Producción y mermas", "Operaciones fuera de turno"],
])("opens %s from the catalog and returns to the product list", async (tab, title) => {
  const user = userEvent.setup()
  setupInventory(() => { throw new Error("No se esperaban cambios") })
  render(<InventoryPage />)
  await screen.findByText("Harina")
  await user.click(screen.getByRole("button", { name: tab }))
  expect(screen.getByRole("heading", { name: title })).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Volver" }))
  expect(await screen.findByText("Harina")).toBeInTheDocument()
})

it("opens a product's supplier relations and refreshes the list on close", async () => {
  const user = userEvent.setup()
  const requests = setupInventory(() => { throw new Error("No se esperaban cambios") })
  render(<InventoryPage />)
  const row = (await screen.findByText("Harina")).closest("tr")!
  await user.click(within(row).getByRole("button", { name: "Acciones" }))
  expect(within(row).queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument()
  await user.click(within(row).getByRole("button", { name: "Proveedores" }))
  expect(await screen.findByText("No hay proveedores asignados a este producto.")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Cerrar" }))
  expect(await screen.findByText("Harina")).toBeInTheDocument()
  expect(requests.mock.calls.filter(([url]) => url.startsWith(`${productsUrl}?`))).toHaveLength(2)
})
