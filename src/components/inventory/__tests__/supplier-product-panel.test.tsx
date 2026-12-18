import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import SupplierProductPanel from "../supplier-product-panel"

const relationsUrl = "/api/inventario/productos/product-1/proveedores"
const suppliersUrl = "/api/inventario/proveedores?pageSize=500&status=Activo"
const mill = { id: "mill", legalName: "Molino Norte", taxId: "B12345678" }
const dairy = { id: "dairy", legalName: "Lácteos Sur", taxId: "B87654321" }
const produce = { id: "produce", legalName: "Fruta Fresca", taxId: "B12349876" }
const existing = {
  id: "relation-1", supplierId: mill.id, supplier: mill, supplierReference: "HAR-20",
  purchasePriceExcludingVat: 22.50, deliveryLeadTimeDays: 2, minimumOrder: 50, isPrimary: true, active: true,
}
const newRelation = {
  id: "relation-2", supplierId: dairy.id, supplier: dairy, supplierReference: null,
  purchasePriceExcludingVat: null, deliveryLeadTimeDays: null, minimumOrder: null, isPrimary: false, active: true,
}

function renderPanel() {
  const onClose = vi.fn()
  render(<SupplierProductPanel productId="product-1" productCode="MP-001" onClose={onClose} />)
  return onClose
}

afterEach(() => vi.unstubAllGlobals())

it("searches assigned suppliers by reference and available suppliers by NIF, then assigns purchase terms", async () => {
  const user = userEvent.setup()
  const fetchSuppliers = vi.fn()
    .mockResolvedValueOnce(Response.json([existing]))
    .mockResolvedValueOnce(Response.json({ suppliers: [mill, dairy, produce] }))
    .mockResolvedValueOnce(Response.json({}, { status: 201 }))
    .mockResolvedValueOnce(Response.json([existing, { ...newRelation, isPrimary: true }]))
  vi.stubGlobal("fetch", fetchSuppliers)
  const onClose = renderPanel()

  expect(await screen.findByRole("row", { name: /Molino Norte.*HAR-20.*22.50 €.*2 días.*50.00 €/ })).toBeInTheDocument()
  const search = screen.getByPlaceholderText("Buscar proveedor...")
  fireEvent.change(search, { target: { value: "sin coincidencia" } })
  expect(screen.queryByRole("row", { name: /Molino Norte/ })).not.toBeInTheDocument()
  fireEvent.change(search, { target: { value: "har-20" } })
  expect(screen.getByRole("row", { name: /Molino Norte/ })).toBeInTheDocument()
  fireEvent.change(search, { target: { value: "" } })

  await user.click(screen.getByRole("button", { name: "+ Asignar proveedor" }))
  await user.click(screen.getByRole("button", { name: "Asignar" }))
  expect(screen.getByText("Selecciona un proveedor")).toBeInTheDocument()
  expect(screen.queryByRole("option", { name: /Molino Norte/ })).not.toBeInTheDocument()
  const availableSearch = screen.getByPlaceholderText("Buscar proveedor disponible...")
  fireEvent.change(availableSearch, { target: { value: "fruta" } })
  expect(screen.getByRole("option", { name: /Fruta Fresca/ })).toBeInTheDocument()
  fireEvent.change(availableSearch, { target: { value: "b87654321" } })
  expect(screen.queryByRole("option", { name: /Fruta Fresca/ })).not.toBeInTheDocument()
  await user.selectOptions(screen.getByRole("combobox"), dairy.id)
  fireEvent.change(screen.getByPlaceholderText("Ref. proveedor"), { target: { value: "REF-L" } })
  fireEvent.change(screen.getByPlaceholderText("Precio compra sin IVA (€)"), { target: { value: "11.25" } })
  fireEvent.change(screen.getByPlaceholderText("Plazo entrega (días)"), { target: { value: "3" } })
  fireEvent.change(screen.getByPlaceholderText("Pedido mínimo (€)"), { target: { value: "25" } })
  await user.click(screen.getByRole("checkbox", { name: "Proveedor principal" }))
  await user.click(screen.getByRole("button", { name: "Asignar" }))

  expect(await screen.findByText("Proveedor asignado correctamente")).toBeInTheDocument()
  expect(await screen.findByRole("row", { name: /Lácteos Sur/ })).toBeInTheDocument()
  expect(fetchSuppliers).toHaveBeenNthCalledWith(2, suppliersUrl)
  expect(fetchSuppliers).toHaveBeenNthCalledWith(3, relationsUrl, expect.objectContaining({
    method: "POST",
    body: JSON.stringify({
      supplierId: dairy.id, supplierReference: "REF-L", purchasePriceExcludingVat: 11.25,
      deliveryLeadTimeDays: 3, minimumOrder: 25, isPrimary: true,
    }),
  }))
  await user.click(screen.getByRole("button", { name: "Cerrar" }))
  expect(onClose).toHaveBeenCalledOnce()
})

it("changes the primary supplier and removes the relation only after confirmation", async () => {
  const user = userEvent.setup()
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
  const fetchSuppliers = vi.fn()
    .mockResolvedValueOnce(Response.json([newRelation]))
    .mockResolvedValueOnce(Response.json({ suppliers: [dairy] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([{ ...newRelation, isPrimary: true }]))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([]))
  vi.stubGlobal("confirm", confirm)
  vi.stubGlobal("fetch", fetchSuppliers)
  renderPanel()

  await user.click(await screen.findByRole("button", { name: /Hacer principal/ }))
  expect(await screen.findByRole("button", { name: "★ Principal" })).toBeInTheDocument()
  const row = screen.getByRole("row", { name: /Lácteos Sur/ })
  await user.click(within(row).getByRole("button", { name: "Desasignar" }))
  expect(fetchSuppliers).toHaveBeenCalledTimes(4)
  await user.click(within(row).getByRole("button", { name: "Desasignar" }))

  expect(await screen.findByText("Proveedor desasignado")).toBeInTheDocument()
  expect(await screen.findByText("No hay proveedores asignados a este producto.")).toBeInTheDocument()
  expect(fetchSuppliers).toHaveBeenNthCalledWith(3, relationsUrl, expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ relationId: newRelation.id, isPrimary: true }),
  }))
  expect(fetchSuppliers).toHaveBeenNthCalledWith(5, `${relationsUrl}?relationId=${newRelation.id}`, { method: "DELETE" })
})

it("sends null for optional terms and displays the reason when the relation cannot be created", async () => {
  const user = userEvent.setup()
  const fetchSuppliers = vi.fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ suppliers: [dairy] }))
    .mockResolvedValueOnce(Response.json({ error: "Proveedor inactivo" }, { status: 409 }))
  vi.stubGlobal("fetch", fetchSuppliers)
  renderPanel()
  await screen.findByText("No hay proveedores asignados a este producto.")

  await user.click(screen.getByRole("button", { name: "+ Asignar proveedor" }))
  await user.selectOptions(screen.getByRole("combobox"), dairy.id)
  await user.click(screen.getByRole("button", { name: "Asignar" }))

  expect(await screen.findByText("Proveedor inactivo")).toBeInTheDocument()
  expect(screen.getByRole("combobox")).toHaveValue(dairy.id)
  expect(fetchSuppliers).toHaveBeenLastCalledWith(relationsUrl, expect.objectContaining({
    method: "POST",
    body: JSON.stringify({
      supplierId: dairy.id, supplierReference: null, purchasePriceExcludingVat: null,
      deliveryLeadTimeDays: null, minimumOrder: null, isPrimary: false,
    }),
  }))
})

it("reports a failed relation lookup", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Sin conexión")))
  renderPanel()
  expect(await screen.findByText("Error al cargar los proveedores")).toBeInTheDocument()
})
