import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import ReceiptsPanel from "../receipts-panel"

afterEach(() => vi.unstubAllGlobals())

const supplier = { id: "supplier-1", legalName: "Molino Norte" }
const product = { id: "flour", code: "HAR-001", posDescription: "Harina", purchaseUnit: "kg", baseUnitCost: 2, purchaseVatPercentage: 10 }
const receipt = {
  id: "receipt-1", deliveryNoteCode: "ALB-001", receivedAt: "2026-10-04T12:00:00Z", transportCost: 0,
  supplier, receivedBy: null, _count: { lines: 1 },
}

it("registers a reception with the selected supplier and line and keeps it editable after a failed save", async () => {
  const user = userEvent.setup()
  const save = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json(receipt, { status: 201 }))
  let saved = false
  const fetchReceipts = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes("/proveedores")) return Response.json({ suppliers: [supplier] })
    if (url.includes("/recepciones/productos")) return Response.json({ products: [product] })
    if (init?.method === "POST") {
      const response = save()
      saved = response.ok
      return response
    }
    return Response.json({ receipts: saved ? [receipt] : [], total: saved ? 1 : 0, page: 1 })
  })
  vi.stubGlobal("fetch", fetchReceipts)
  render(<ReceiptsPanel />)
  expect(await screen.findByText("No se encontraron recepciones.")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "+ Nueva recepción" }))
  await screen.findByRole("option", { name: supplier.legalName })
  await user.selectOptions(screen.getByLabelText("Proveedor *"), supplier.id)
  fireEvent.change(screen.getByPlaceholderText("Ej: ALB-2026-00123"), { target: { value: receipt.deliveryNoteCode } })
  await user.click(await screen.findByPlaceholderText("Buscar producto..."))
  await user.click(await screen.findByRole("option", { name: /HAR-001 Harina/ }))
  expect(screen.getByText("Total albarán: 2.20 EUR")).toBeInTheDocument()

  const submit = screen.getByRole("button", { name: "Registrar recepcion" })
  await user.click(submit)
  expect(await screen.findByText("Error al crear recepción")).toBeInTheDocument()
  expect(screen.getByDisplayValue(receipt.deliveryNoteCode)).toBeInTheDocument()
  await user.click(submit)
  expect(await screen.findByRole("status")).toHaveTextContent("Recepción registrada correctamente")
  expect(await screen.findByText(receipt.deliveryNoteCode)).toBeInTheDocument()
  const request = fetchReceipts.mock.calls.filter(([, init]) => init?.method === "POST").at(-1)
  expect(request?.[0]).toBe("/api/inventario/recepciones")
  expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({
    supplierId: supplier.id, deliveryNoteCode: receipt.deliveryNoteCode, lines: [{ productId: product.id, receivedQuantity: 1, unitPrice: 2 }],
  })
})

it("combines listing filters and resets pagination when a filter changes", async () => {
  const user = userEvent.setup()
  const fetchReceipts = vi.fn(async (url: string) => {
    if (url.includes("/proveedores")) return Response.json({ suppliers: [supplier] })
    const { searchParams } = new URL(url, "http://localhost")
    const page = Number(searchParams.get("page"))
    return Response.json({ receipts: [{ ...receipt, deliveryNoteCode: `ALB-00${page}` }], total: 25, page })
  })
  vi.stubGlobal("fetch", fetchReceipts)
  render(<ReceiptsPanel />)
  await screen.findByText("ALB-001")
  await user.click(screen.getByRole("button", { name: "Siguiente" }))
  await screen.findByText("ALB-002")
  await user.click(screen.getByRole("button", { name: "Anterior" }))
  await screen.findByText("ALB-001")
  await user.click(screen.getByRole("button", { name: "Siguiente" }))
  await screen.findByText("ALB-002")

  await user.selectOptions(screen.getByRole("combobox"), supplier.id)
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-10-01" } })
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-10-31" } })
  fireEvent.change(screen.getByPlaceholderText("Buscar por albarán..."), { target: { value: "ALB" } })
  expect(await screen.findByText("Página 1 de 2")).toBeInTheDocument()
  expect(fetchReceipts).toHaveBeenLastCalledWith(
    "/api/inventario/recepciones?page=1&pageSize=20&search=ALB&supplierId=supplier-1&startDate=2026-10-01&endDate=2026-10-31",
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  )
})

it("shows the linked invoice and rounded VAT rates without allowing changes to the reception", async () => {
  const linked = {
    ...receipt,
    invoice: { id: "invoice-1", series: "A", number: "42", workflowStatus: "IN_REVIEW", accountingInvoice: { id: "capture-1" } },
    lines: [
      { id: "goods", product: { ...product, purchaseVatPercentage: 5.5 }, receivedQuantity: 2, unitPrice: 100, dueDate: "2026-10-18" },
      { id: "generic", product: null, genericDescription: "Envase", genericVatPercentage: 0, receivedQuantity: 1, unitPrice: 10 },
    ],
  }
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("/proveedores")) return Response.json({ suppliers: [supplier] })
    if (url.endsWith("/receipt-1")) return Response.json(linked)
    return Response.json({ receipts: [linked], total: 1, page: 1 })
  }))
  render(<ReceiptsPanel canEdit canDelete />)
  expect(await screen.findByRole("link", { name: "Ver captura" })).toHaveAttribute("href", "/gestoria?capturaId=capture-1")
  expect(screen.queryByRole("button", { name: /Modificar|Eliminar/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Ver" }))
  expect(await screen.findByText("A/42 · estado En cotejo")).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Ver captura de gestoría" })).toHaveAttribute("href", "/gestoria?capturaId=capture-1")
  expect(screen.queryByRole("button", { name: "Modificar" })).not.toBeInTheDocument()
  expect(screen.getByRole("row", { name: /HAR-001.*IVA 5.5%.*211.00 €/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /Envase.*Sin IVA.*10.00 €/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /Total albarán:.*221.00 €/ })).toBeInTheDocument()
})

it("keeps a reception if deletion is canceled or rejected, then reloads on success", async () => {
  const user = userEvent.setup()
  const remove = vi.fn()
    .mockReturnValueOnce(Response.json({}, { status: 409 }))
    .mockReturnValueOnce(Response.json({}))
  let removed = false
  const fetchReceipts = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes("/proveedores")) return Response.json({ suppliers: [supplier] })
    if (init?.method === "DELETE") {
      const response = remove()
      removed = response.ok
      return response
    }
    return Response.json({ receipts: removed ? [] : [receipt], total: removed ? 0 : 1, page: 1 })
  })
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  vi.stubGlobal("fetch", fetchReceipts)
  render(<ReceiptsPanel canDelete />)
  const button = await screen.findByRole("button", { name: "Eliminar" })
  await user.click(button)
  expect(remove).not.toHaveBeenCalled()
  await user.click(button)
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al eliminar recepción")
  await user.click(button)
  expect(await screen.findByRole("status")).toHaveTextContent("Recepción eliminada")
  expect(await screen.findByText("No se encontraron recepciones.")).toBeInTheDocument()
  expect(fetchReceipts).toHaveBeenCalledWith("/api/inventario/recepciones/receipt-1", { method: "DELETE" })
})

describe("ReceiptsPanel", () => {
  it("opens a saved reception in edit mode", async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/api/inventario/recepciones?")) {
        return {
          ok: true,
          json: async () => ({
            receipts: [{
              id: "receipt-1",
              deliveryNoteCode: "ALB-001",
              receivedAt: "2026-10-01T00:00:00.000Z",
              transportCost: 1.5,
              notes: "Recepción inicial",
              supplier: { legalName: "Proveedor prueba" },
              receivedBy: { name: "Admin" },
              _count: { lines: 1 },
            }],
            total: 1,
          }),
        }
      }
      if (url.endsWith("/recepciones/receipt-1")) {
        return {
          ok: true,
          json: async () => ({
            id: "receipt-1",
            deliveryNoteCode: "ALB-001",
            receivedAt: "2026-10-01T00:00:00.000Z",
            transportCost: 1.5,
            notes: "Recepción inicial",
            supplier: { id: "supplier-1", legalName: "Proveedor prueba" },
            receivedBy: { name: "Admin" },
            lines: [{
              id: "line-1",
              receivedQuantity: 4,
              packageCount: 6,
              unitPrice: 2.5,
              batch: "LOT-1",
              dueDate: null,
              product: { id: "product-1", code: "MP-001", posDescription: "Harina", purchaseUnit: "SACO", isWeightBased: true, itemType: "MP", purchaseVatPercentage: 10, vatPercentage: null },
            }],
          }),
        }
      }
      if (url.includes("/api/inventario/proveedores")) return { ok: true, json: async () => ({ suppliers: [] }) }
      if (url.includes("/api/inventario/recepciones/productos")) return { ok: true, json: async () => ({ products: [{ id: "product-1", code: "MP-001", posDescription: "Harina", purchaseUnit: "SACO", baseUnitCost: 2.5 }] }) }
      return { ok: true, json: async () => ({}) }
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<ReceiptsPanel canEdit />)
    await screen.findByText("ALB-001")

    await user.click(screen.getByRole("button", { name: "Ver" }))
    expect(await screen.findByText("Coste Unit. con IVA")).toBeInTheDocument()
    expect(screen.getAllByText("IVA 10%")).toHaveLength(2)
    expect(screen.getByText("Desglose por IVA")).toBeInTheDocument()
    expect(screen.getByText("Cuota")).toBeInTheDocument()
    expect(screen.getByText("Subtotal sin IVA")).toBeInTheDocument()
    expect(screen.getByText("Bandejas / elementos")).toBeInTheDocument()
    expect(screen.getByText("Bandejas / elementos: 6")).toBeInTheDocument()
    expect(screen.queryByText("Precio Unit.")).not.toBeInTheDocument()
    expect(screen.getAllByText("11.00 €")).toHaveLength(3)
    expect(screen.getAllByText("10.00 €")).toHaveLength(3)
    expect(screen.getByText("Productos sin IVA:")).toBeInTheDocument()
    expect(screen.getByText("Transporte:")).toBeInTheDocument()
    expect(screen.getByText("1.50 €")).toBeInTheDocument()
    expect(screen.getByText("Total albarán:")).toBeInTheDocument()
    expect(screen.getByText("12.50 €")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Volver" }))

    await screen.findByText("ALB-001")
    await user.click(screen.getByRole("button", { name: "Modificar" }))

    expect(await screen.findByRole("heading", { name: "Modificar recepción" })).toBeInTheDocument()
    expect(screen.getByDisplayValue("ALB-001")).toBeInTheDocument()
    expect(screen.getByDisplayValue("Recepción inicial")).toBeInTheDocument()
  })

  it("shows a generic item in the saved receipt and keeps its fields when editing", async () => {
    const user = userEvent.setup()
    const receipt = {
      id: "receipt-1",
      deliveryNoteCode: "ALB-HALLOWEEN",
      receivedAt: "2026-10-01T00:00:00.000Z",
      transportCost: 0,
      notes: null,
      supplier: { id: "supplier-1", legalName: "Proveedor prueba" },
      receivedBy: { name: "Socio" },
      _count: { lines: 1 },
      lines: [{
        id: "line-1",
        productId: null,
        product: null,
        genericDescription: "Decoración de Halloween",
        genericVatPercentage: "21",
        receivedQuantity: "2",
        packageCount: 1,
        unitPrice: "5",
      }],
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (init?.method === "PATCH") return Response.json({ id: receipt.id })
      if (url.includes("/proveedores")) return Response.json({ suppliers: [receipt.supplier] })
      if (url.includes("/recepciones/productos")) return Response.json({ products: [] })
      if (url.endsWith(`/recepciones/${receipt.id}`)) return Response.json(receipt)
      return Response.json({ receipts: [receipt], total: 1 })
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<ReceiptsPanel canEdit />)
    await user.click(await screen.findByRole("button", { name: "Ver" }))
    const row = await screen.findByRole("row", { name: /Decoración de Halloween/ })
    expect(within(row).getByRole("cell", { name: "PRODUCTO GENÉRICO" })).toBeInTheDocument()
    expect(within(row).getByRole("cell", { name: "IVA 21%" })).toBeInTheDocument()
    expect(within(row).getByRole("cell", { name: "12.10 €" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Modificar" }))
    expect(screen.getByDisplayValue("PRODUCTO GENÉRICO")).toBeInTheDocument()
    expect(screen.getByLabelText("IVA del producto genérico (%) *")).toHaveValue(21)
    const description = screen.getByLabelText("Descripción del producto genérico *")
    expect(description).toHaveValue("Decoración de Halloween")
    await user.clear(description)
    await user.type(description, "Guirnaldas")
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/inventario/recepciones/receipt-1",
      expect.objectContaining({ method: "PATCH" }),
    ))
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")?.[1]
    expect(JSON.parse(String(patch?.body))).toMatchObject({
      lines: [{ productId: null, genericDescription: "Guirnaldas", genericVatPercentage: 21, receivedQuantity: 2, unitPrice: 5 }],
    })
  })

  it("removes a checked reception from the pending filter and shows it as reviewed on reload", async () => {
    const user = userEvent.setup()
    const receipt = {
      id: "receipt-1",
      deliveryNoteCode: "ALB-001",
      receivedAt: "2026-11-30T00:00:00.000Z",
      updatedAt: "2026-11-30T12:00:00.000Z",
      reviewedAt: null as string | null,
      supplier: { legalName: "Proveedor prueba" },
      receivedBy: { name: "Empleado" },
      _count: { lines: 1 },
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost")
      if (url.pathname.endsWith("/proveedores")) return Response.json({ suppliers: [] })
      if (url.pathname.endsWith("/revision")) {
        expect(JSON.parse(String(init?.body))).toEqual({ reviewed: true, updatedAt: receipt.updatedAt })
        receipt.reviewedAt = "2026-12-01T10:00:00.000Z"
        return Response.json({ ...receipt, reviewedBy: { name: "Socio" } })
      }
      const review = url.searchParams.get("review")
      const visible = review === "reviewed" ? Boolean(receipt.reviewedAt) : review !== "pending" || !receipt.reviewedAt
      return Response.json({
        receipts: visible ? [receipt] : [],
        total: visible ? 1 : 0,
        page: 1,
        reviewCounts: { pending: receipt.reviewedAt ? 0 : 1, reviewed: receipt.reviewedAt ? 1 : 0 },
      })
    })
    vi.stubGlobal("fetch", fetchMock)
    render(<ReceiptsPanel canReview />)

    const filter = screen.getByRole("combobox", { name: "Revisión" })
    await user.selectOptions(filter, "pending")
    const check = await screen.findByRole("checkbox", { name: "Revisión del albarán ALB-001" })
    await waitFor(() => expect(check).toBeEnabled())
    await user.click(check)

    expect(await screen.findByText("No hay recepciones pendientes de revisar con estos filtros.")).toBeInTheDocument()
    expect(screen.getByText("Pendientes: 0 · Revisadas: 1")).toBeInTheDocument()
    await user.selectOptions(filter, "reviewed")
    expect(await screen.findByRole("checkbox", { name: "Revisión del albarán ALB-001" })).toBeChecked()
  })
})

describe("ReceiptsPanel linked reception permissions", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith("/api/inventario/proveedores")) return { ok: true, json: async () => ({ suppliers: [] }) }
      return {
        ok: true,
        json: async () => ({
          receipts: [{
            id: "receipt-1",
            deliveryNoteCode: "ALB-1",
            receivedAt: "2026-08-01T00:00:00.000Z",
            transportCost: 0,
            notes: null,
            supplier: { legalName: "Proveedor Uno" },
            receivedBy: { name: "Empleado" },
            invoice: { id: "invoice-1", series: "A", number: "42", workflowStatus: "DRAFT", accountingInvoice: { id: "capture-1", reconciliationStatus: "LINKED" } },
            _count: { lines: 1 },
          }],
          total: 1,
        }),
      }
    }))
  })

  it("hides edit and delete actions for a linked reception", async () => {
    render(<ReceiptsPanel canEdit canDelete canReview />)

    expect(await screen.findByText("ALB-1")).toBeInTheDocument()
    expect(screen.getByText(/Factura vinculada/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Modificar" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Revisión del albarán ALB-1" })).toBeEnabled()
  })
})
