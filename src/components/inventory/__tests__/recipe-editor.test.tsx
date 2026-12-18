import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import RecipeEditor from "../recipe-editor"

afterEach(() => vi.unstubAllGlobals())

const catalogs = {
  FAMILIA: [{ id: "family-1", type: "FAMILIA", value: "Salados", codePrefix: "SLD" }],
  SUBFAMILIA: [],
  SECCION: [{ id: "section-1", type: "SECCION", value: "Cafetería" }],
  UNIDAD_MEDIDA: [{ id: "unit-1", type: "UNIDAD_MEDIDA", value: "ud" }],
  CODIGO_IVA: [{ id: "vat-1", type: "CODIGO_IVA", value: "RD10" }],
  VALORACION: [{ id: "valuation-1", type: "VALORACION", value: "PMP" }],
  UBICACION: [],
  SI_NO: [{ id: "no-1", type: "SI_NO", value: "NO" }, { id: "yes-1", type: "SI_NO", value: "SI" }],
  CONSERVACION: [],
}

describe("RecipeEditor", () => {
  it("creates recipe and output product from the same form", async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn().mockResolvedValue(undefined)
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: 1, recipe: { product: { code: "PT-SLD-001" } } }),
    })
    vi.stubGlobal("fetch", fetchMock)

    render(
      <RecipeEditor
        products={[{ id: "component-1", code: "MP-LAC-001", posDescription: "Queso", baseStockUnit: "kg", status: "Activo", stockControl: "SI" }]}
        catalogs={catalogs}
        onCancel={vi.fn()}
        onSaved={onSaved}
      />,
    )

    expect(screen.queryByText("Producto elaborado")).not.toBeInTheDocument()
    await user.type(screen.getByLabelText("Nombre TPV *"), "Croissant jamón y queso")
    await user.type(screen.getByLabelText("Descripción completa *"), "Croissant relleno de jamón y queso")
    await user.selectOptions(screen.getByLabelText("Familia *"), "Salados")
    await user.selectOptions(screen.getByLabelText("Sección *"), "Cafetería")
    await user.selectOptions(screen.getByLabelText("Código IVA *"), "RD10")
    await user.type(screen.getByLabelText("IVA venta *"), "10")
    await user.type(screen.getByLabelText("Precio venta con IVA *"), "3,30")
    await user.click(screen.getByRole("combobox", { name: "Componente 1" }))
    await user.type(screen.getByPlaceholderText("Escribir para filtrar..."), "queso")
    await user.click(screen.getByRole("option", { name: /MP-LAC-001 Queso/ }))
    await user.type(screen.getByLabelText("Cantidad componente 1"), "1")
    await user.click(screen.getByRole("button", { name: "Crear y activar" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const request = fetchMock.mock.calls[0]
    const payload = JSON.parse(request[1].body)
    expect(payload).toMatchObject({
      mode: "NEW_RECIPE",
      activate: true,
      product: {
        posDescription: "Croissant jamón y queso",
        itemType: "PT",
        family: "Salados",
        salePriceIncludingVat: 3.3,
      },
      components: [{ componentProductId: "component-1", quantityPerUnit: 1 }],
    })
    expect(screen.getByLabelText("Componente 1")).toHaveClass("text-gray-900")
    expect(onSaved).toHaveBeenCalledWith("Receta y producto PT-SLD-001 creados y activados")
  })

  it("calculates the cost of one produced unit from three component quantities", async () => {
    const products = [
      { id: "component-1", code: "MP-LAC-001", posDescription: "Queso", baseStockUnit: "kg", status: "Activo", stockControl: "SI", baseUnitCost: 20, purchaseToBaseFactor: null },
      { id: "component-2", code: "MP-CAR-001", posDescription: "Jamón", baseStockUnit: "kg", status: "Activo", stockControl: "SI", baseUnitCost: 10, purchaseToBaseFactor: null },
      { id: "component-3", code: "MP-HAR-001", posDescription: "Harina", baseStockUnit: "kg", status: "Activo", stockControl: "SI", baseUnitCost: 4, purchaseToBaseFactor: null },
    ]

    render(<RecipeEditor products={products} catalogs={catalogs} onCancel={vi.fn()} onSaved={vi.fn().mockResolvedValue(undefined)} />)

    const user = userEvent.setup()
    await user.click(screen.getByRole("combobox", { name: "Componente 1" }))
    await user.click(screen.getByRole("option", { name: /MP-LAC-001 Queso/ }))
    await user.type(screen.getByLabelText("Cantidad componente 1"), "0,04")
    await user.click(screen.getByRole("button", { name: "+ Añadir componente" }))
    await user.click(screen.getByRole("combobox", { name: "Componente 2" }))
    await user.click(screen.getByRole("option", { name: /MP-CAR-001 Jamón/ }))
    await user.type(screen.getByLabelText("Cantidad componente 2"), "0,03")
    await user.click(screen.getByRole("button", { name: "+ Añadir componente" }))
    await user.click(screen.getByRole("combobox", { name: "Componente 3" }))
    await user.click(screen.getByRole("option", { name: /MP-HAR-001 Harina/ }))
    await user.type(screen.getByLabelText("Cantidad componente 3"), "0,10")

    expect(screen.getByText("Coste total de una unidad producida").parentElement).toHaveTextContent("1.5000 €")
    const lineCosts = screen.getAllByText(/Coste unitario:/)
    expect(lineCosts).toHaveLength(3)
    expect(lineCosts[0]).toHaveTextContent("Coste de esta cantidad: 0.8000 €")
    expect(lineCosts[1]).toHaveTextContent("Coste de esta cantidad: 0.3000 €")
    expect(lineCosts[2]).toHaveTextContent("Coste de esta cantidad: 0.4000 €")
  })
})

it("saves a semielaborado draft without a sale price, retaining inputs if creation fails", async () => {
  const user = userEvent.setup()
  const onSaved = vi.fn().mockResolvedValue(undefined)
  const fetchRecipe = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ recipe: { product: { code: "SE-SEM-001" } } }, { status: 201 }))
  vi.stubGlobal("fetch", fetchRecipe)
  render(<RecipeEditor
    products={[{ id: "flour", code: "HAR-001", posDescription: "Harina", baseStockUnit: "kg", status: "Activo", stockControl: "SI", baseUnitCost: 25, purchaseToBaseFactor: 25 }]}
    catalogs={{
      ...catalogs, FAMILIA: [...catalogs.FAMILIA, { id: "family-2", type: "FAMILIA", value: "Semielaborados", codePrefix: "SEM" }],
      SUBFAMILIA: [{ id: "subfamily", type: "SUBFAMILIA", value: "Masas" }],
      UBICACION: [{ id: "shelf", type: "UBICACION", value: "Cámara" }],
      CONSERVACION: [{ id: "cold", type: "CONSERVACION", value: "Refrigerado" }],
    }}
    onCancel={vi.fn()} onSaved={onSaved}
  />)
  const save = screen.getByRole("button", { name: "Guardar borrador" })
  expect(save).toBeDisabled()
  await user.selectOptions(screen.getByLabelText("Tipo *"), "SE")
  const family = screen.getByLabelText("Familia *")
  expect(within(family).queryByRole("option", { name: "Salados" })).not.toBeInTheDocument()
  await user.selectOptions(family, "Semielaborados")
  await user.selectOptions(screen.getByLabelText("Subfamilia"), "Masas")
  await user.selectOptions(screen.getByLabelText("Sección *"), "Cafetería")
  await user.selectOptions(screen.getByLabelText("Código IVA *"), "RD10")
  await user.selectOptions(screen.getByLabelText("Ubicación"), "Cámara")
  await user.selectOptions(screen.getByLabelText("Conservación"), "Refrigerado")
  await user.selectOptions(screen.getByLabelText("Unidad base *"), "ud")
  await user.selectOptions(screen.getByLabelText("Control lote *"), "SI")
  for (const [label, value] of [
    ["Nombre TPV *", "Masa madre"], ["Descripción completa *", "Masa madre de trigo"],
    ["Vida útil días", "2"], ["Alérgenos", "Gluten"], ["Stock mínimo", "1"],
    ["Stock máximo", "20"], ["Punto pedido", "5"], ["Merma estándar %", "3"], ["Notas", "Refrigerar"],
  ]) fireEvent.change(screen.getByLabelText(label), { target: { value } })
  await user.click(screen.getByRole("combobox", { name: "Componente 1" }))
  await user.click(screen.getByRole("option", { name: /HAR-001 Harina/ }))
  expect(save).toBeDisabled()
  fireEvent.change(screen.getByLabelText("Cantidad componente 1"), { target: { value: "1,5" } })
  expect(screen.queryByLabelText("Precio venta con IVA *")).not.toBeInTheDocument()
  await user.click(save)
  expect(await screen.findByText("No se pudo guardar la receta")).toBeInTheDocument()
  expect(screen.getByLabelText("Cantidad componente 1")).toHaveValue("1,5")
  await user.click(save)

  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("Receta y producto SE-SEM-001 creados en borrador"))
  const submitted = JSON.parse(fetchRecipe.mock.calls[1][1].body)
  expect(submitted).toMatchObject({
    mode: "NEW_RECIPE", activate: false, components: [{ componentProductId: "flour", quantityPerUnit: 1.5 }],
    product: {
      itemType: "SE", family: "Semielaborados", subfamily: "Masas",
      minimumStock: 1, maximumStock: 20, reorderPoint: 5, shelfLifeDays: 2,
      location: "Cámara", storageConditions: "Refrigerado", allergens: "Gluten",
    },
  })
  expect(submitted.product).not.toHaveProperty("salePriceIncludingVat")
})
