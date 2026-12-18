import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import SuppliersPanel from "../suppliers-panel"

const supplier = {
  id: "supplier-1",
  legalName: "Proveedor vinculado",
  taxId: "B12345678",
  serviceCategory: null,
  contactName: null,
  status: "Activo",
  reliabilityRating: null,
  _count: { products: 1 },
}

afterEach(() => vi.unstubAllGlobals())

describe("SuppliersPanel", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
    vi.stubGlobal("confirm", vi.fn(() => true))
  })

  it("shows why a supplier was not deleted when the API returns a conflict", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ suppliers: [supplier], total: 1 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: "No se puede eliminar el proveedor porque todavía tiene vinculaciones.",
        code: "PROVIDER_HAS_LINKS",
        links: { products: 2, receipts: 1, invoices: 0, creditors: 0 },
        details: { products: ["P-1 · Harina", "P-2 · Azúcar"], receipts: ["ALB-1"] },
      }), { status: 409 }))

    const user = userEvent.setup()
    render(<SuppliersPanel canDelete />)

    await user.click(await screen.findByRole("button", { name: "Eliminar" }))

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("No se ha eliminado el proveedor")
      expect(screen.getByRole("alert")).toHaveTextContent("2 productos, 1 recepción")
      expect(screen.getByRole("alert")).toHaveTextContent("productos: P-1 · Harina, P-2 · Azúcar")
      expect(screen.getByRole("alert")).toHaveTextContent("recepción: ALB-1")
    })
    expect(screen.getByRole("button", { name: "Eliminar" })).toBeInTheDocument()
  })
})

it("validates required data, keeps a rejected supplier draft and displays its commercial terms after saving", async () => {
  const user = userEvent.setup()
  let created: typeof supplier | null = null
  const save = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({}, { status: 201 }))
  const fetchSuppliers = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const response = save()
      if (response.ok) created = { ...supplier, ...JSON.parse(String(init.body)) }
      return response
    }
    return Response.json({ suppliers: created ? [created] : [], total: created ? 1 : 0 })
  })
  vi.stubGlobal("fetch", fetchSuppliers)
  render(<SuppliersPanel />)
  await screen.findByText("No se encontraron proveedores.")
  await user.click(screen.getByRole("button", { name: "+ Nuevo proveedor" }))
  const submit = screen.getByRole("button", { name: "Crear proveedor" })
  await user.click(submit)
  expect(await screen.findByText("La razón social es obligatoria")).toBeInTheDocument()
  expect(screen.getByText("El CIF/NIF es obligatorio")).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()

  fireEvent.change(screen.getByPlaceholderText("Harinas del Sur S.L."), { target: { value: "Molino Norte" } })
  fireEvent.change(screen.getByPlaceholderText("B12345678"), { target: { value: supplier.taxId } })
  await user.click(screen.getByRole("button", { name: "Datos comerciales" }))
  fireEvent.change(screen.getByPlaceholderText("Harinas, Lácteos, Café, Envases..."), { target: { value: "Harinas" } })
  fireEvent.change(screen.getByPlaceholderText("3"), { target: { value: "2" } })
  fireEvent.change(screen.getByPlaceholderText("50"), { target: { value: "25" } })
  await user.click(screen.getByRole("button", { name: "Control y evaluación" }))
  for (const rating of ["Fiabilidad", "Calidad", "Precio"]) {
    const controls = screen.getByText(`${rating} (1-5)`).parentElement!
    await user.click(within(controls).getByRole("radio", { name: "4" }))
  }
  await user.click(submit)
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al crear el proveedor")
  expect(screen.getByDisplayValue("Molino Norte")).toBeInTheDocument()
  await user.click(submit)

  expect(await screen.findByRole("status")).toHaveTextContent("Proveedor creado correctamente")
  const row = await screen.findByRole("row", { name: /Molino Norte.*Harinas.*★★★★☆/ })
  expect(within(row).queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument()
  const [, init] = fetchSuppliers.mock.calls.find(([, request]) => request?.method === "POST")!
  expect(JSON.parse(String(init?.body))).toMatchObject({
    legalName: "Molino Norte", taxId: supplier.taxId, reliabilityRating: 4, minimumOrder: 25, deliveryLeadTimeDays: 2,
  })
})

it("prefills a supplier edit, handles rejected changes and refreshes after saving and deleting it", async () => {
  const user = userEvent.setup()
  const put = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({}))
  let record: typeof supplier | null = supplier
  const fetchSuppliers = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      const response = put()
      if (response.ok) record = { ...supplier, ...JSON.parse(String(init.body)) }
      return response
    }
    if (init?.method === "DELETE") {
      record = null
      return Response.json({})
    }
    return Response.json({ suppliers: record ? [record] : [], total: record ? 1 : 0 })
  })
  vi.stubGlobal("fetch", fetchSuppliers)
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  render(<SuppliersPanel canDelete />)

  await user.click(await screen.findByRole("button", { name: "Editar" }))
  const name = screen.getByDisplayValue(supplier.legalName)
  expect(screen.getByDisplayValue(supplier.taxId)).toBeInTheDocument()
  fireEvent.change(name, { target: { value: "Nuevo nombre" } })
  const save = screen.getByRole("button", { name: "Actualizar" })
  await user.click(save)
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al actualizar el proveedor")
  await user.click(save)
  expect(await screen.findByRole("status")).toHaveTextContent("Proveedor actualizado correctamente")
  expect(await screen.findByText("Nuevo nombre")).toBeInTheDocument()
  const remove = screen.getByRole("button", { name: "Eliminar" })
  await user.click(remove)
  expect(fetchSuppliers.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false)
  await user.click(remove)
  expect(await screen.findByRole("status")).toHaveTextContent("Proveedor eliminado correctamente")
  expect(await screen.findByText("No se encontraron proveedores.")).toBeInTheDocument()
  expect(fetchSuppliers).toHaveBeenCalledWith("/api/inventario/proveedores/supplier-1", { method: "DELETE" })
})
