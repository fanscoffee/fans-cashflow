import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next-auth/react", () => ({ useSession: vi.fn() }))

import { useSession } from "next-auth/react"
import AccountingPanel from "../accounting-panel"

const capture = {
  id: "capture-1",
  date: "2026-08-01T00:00:00.000Z",
  invoiceNumber: "A/42",
  supplierOrCreditor: "Proveedor Uno",
  taxId: "B12345678",
  concept: "COMPRA",
  exemptBase: 0,
  base21: 10,
  vat21: 2.1,
  base10: 0,
  vat10: 0,
  base4: 0,
  vat4: 0,
  base2: 0,
  vat2: 0,
  totalBase: 10,
  totalVat: 2.1,
  withholdingTax: 0,
  invoiceTotal: 12.1,
  paymentMethod: "TRANSFERENCIA",
  source: "OCR" as const,
  entity: "COFFEE_SHOP" as const,
  documentType: "MERCHANDISE_PURCHASE" as const,
  reconciliationStatus: "SUGGESTED" as const,
  alerts: null,
  createdAt: "2026-08-01T10:00:00.000Z",
}

const suggestions = {
  capture,
  status: "SUGGESTED",
  supplier: { id: "supplier-1", legalName: "Proveedor Uno", taxId: "B12345678", billingAddress: "Calle Mayor 1" },
  supplierCandidates: [{ id: "supplier-1", legalName: "Proveedor Uno", taxId: "B12345678", billingAddress: "Calle Mayor 1", score: 160, reasons: ["NIF coincidente"] }],
  linkedInvoice: null,
  deliveryNotes: [{
    id: "receipt-1",
    deliveryNoteCode: "ALB-1",
    receivedAt: "2026-08-01T00:00:00.000Z",
    lineCount: 1,
    amounts: { base: 10, vat: 2.1, transport: 0, total: 12.1 },
    score: 80,
    reasons: ["base coincidente"],
  }],
  suggestedReceiptIds: ["receipt-1"],
  totals: { invoiceBase: 10, invoiceVat: 2.1, invoiceTotal: 12.1, availableReceiptBase: 10, availableReceiptTotalWithTransport: 10 },
  alerts: [],
}

describe("AccountingPanel reconciliation navigation", () => {
  afterEach(() => vi.unstubAllGlobals())

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useSession).mockReturnValue({ data: { user: { id: "partner-1", role: "PARTNER" } }, status: "authenticated" } as any)
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/sugerencias")) return { ok: true, json: async () => suggestions }
      return { ok: true, json: async () => ({ invoices: [capture], total: 1 }) }
    }))
  })

  it("shows document type and reconciliation status and opens the manual assistant", async () => {
    render(<AccountingPanel />)

    await screen.findByText("A/42")
    expect(screen.getByText("Compra de mercancía")).toBeInTheDocument()
    expect(screen.getByText("Cafetería")).toBeInTheDocument()
    expect(screen.getByText("Sugerida")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Acciones" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Vincular albaranes" }))

    await waitFor(() => expect(screen.getByText("Conciliación de gestoría")).toBeInTheDocument())
    expect(screen.getByText("Selecciona y confirma manualmente")).toBeInTheDocument()
    const receipt = screen.getByRole("checkbox", { name: /ALB-1/ })
    expect(receipt).toHaveAccessibleName(/Base 10\.00 € IVA 2\.10 € Total 12\.10 €/)
    const comparison = within(screen.getByRole("table", { name: "Comparación de factura y albaranes" }))
    const vatRow = within(comparison.getByRole("row", { name: /^IVA/ }))
    expect(vatRow.getAllByRole("cell", { name: "2.10 €" })).toHaveLength(2)

    fireEvent.click(receipt)
    expect(vatRow.getByRole("cell", { name: "0.00 €" })).toBeInTheDocument()
  })

  it("filters the list by month without requiring a year", async () => {
    render(<AccountingPanel />)

    await screen.findByText("A/42")
    fireEvent.change(screen.getByLabelText("Filtrar por mes"), { target: { value: "11" } })

    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenLastCalledWith("/api/gestoria/facturas?page=1&pageSize=20&month=11"))
  })

  it("restores the saved custom VAT breakdown when editing a capture", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({
      total: 1,
      invoices: [{ ...capture, otherVatTaxes: [{ percentage: 18, taxableBase: 50, taxAmount: 9 }] }],
    }))
    render(<AccountingPanel />)

    await screen.findByText("A/42")
    fireEvent.click(screen.getByRole("button", { name: "Acciones" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))

    expect(screen.getByLabelText("Otro IVA (%)")).toHaveValue(18)
    expect(screen.getByLabelText("Base imponible (€)")).toHaveValue(50)
    expect(screen.getByLabelText("Cuota IVA (€)")).toHaveValue(9)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(71.1)
  })
})

describe("AccountingPanel invoice operations", () => {
  const url = "/api/gestoria/facturas"

  beforeEach(() => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { id: "partner-1", role: "PARTNER" }, expires: "2027-01-01" }, status: "authenticated", update: vi.fn(),
    })
  })

  afterEach(() => {
    window.history.replaceState(null, "", "/")
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("keeps the form after a failed save and reloads the list after creating a capture", async () => {
    const fetchInvoices = vi.fn()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({}, { status: 409 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ invoices: [capture], total: 1 }))
    vi.stubGlobal("fetch", fetchInvoices)
    render(<AccountingPanel />)
    await screen.findByText("No hay facturas capturadas.")
    fireEvent.click(screen.getByRole("button", { name: "Leer factura" }))

    expect(screen.getByRole("heading", { name: "Nueva factura de gestoría" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Faltan: Fecha")
    expect(fetchInvoices).toHaveBeenCalledTimes(1)

    fireEvent.change(screen.getByLabelText(/^Fecha/), { target: { value: "2026-08-01" } })
    fireEvent.change(screen.getByLabelText("Factura Nº"), { target: { value: "A/42" } })
    fireEvent.change(screen.getByLabelText("Base 21%"), { target: { value: "100" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo guardar la factura")
    expect(screen.getByLabelText("Factura Nº")).toHaveValue("A/42")
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Factura guardada")
    expect(await screen.findByText("A/42")).toBeInTheDocument()
    const [target, init] = fetchInvoices.mock.calls[2]
    expect(target).toBe(url)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toMatchObject({
      invoiceNumber: "A/42", date: "2026-08-01", totalBase: "100.00", totalVat: "21.00", invoiceTotal: "121.00",
    })
  })

  it("edits a capture without changing its id and displays any returned alerts", async () => {
    const fetchInvoices = vi.fn()
      .mockResolvedValueOnce(Response.json({ invoices: [capture], total: 1 }))
      .mockResolvedValueOnce(Response.json({ alerts: ["Revisar el total"] }))
      .mockResolvedValueOnce(Response.json({ invoices: [capture], total: 1 }))
    vi.stubGlobal("fetch", fetchInvoices)
    render(<AccountingPanel />)
    await screen.findByText("A/42")
    fireEvent.click(screen.getByRole("button", { name: "Acciones" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))
    fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "COMPRA REVISADA" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    expect(await screen.findByRole("status")).toHaveTextContent("Factura guardada con 1 alerta(s)")
    const [target, init] = fetchInvoices.mock.calls[1]
    expect(target).toBe(`${url}/capture-1`)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toMatchObject({ concept: "COMPRA REVISADA", invoiceNumber: "A/42" })
  })

  it("restricts actions on linked invoices and deletes unlinked captures only after confirmation", async () => {
    const linked = { ...capture, id: "capture-2", invoiceNumber: "A/43", inventoryInvoice: { id: "invoice-2" }, reconciliationStatus: "LINKED", documentType: "EXPENSE", entity: "BAKERY" }
    const unclassified = { ...capture, documentType: null, reconciliationStatus: "ISSUE" }
    const fetchInvoices = vi.fn()
      .mockResolvedValueOnce(Response.json({ invoices: [unclassified, linked], total: 2 }))
      .mockResolvedValueOnce(Response.json({}, { status: 409 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ invoices: [linked], total: 1 }))
    vi.stubGlobal("fetch", fetchInvoices)
    vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
    render(<AccountingPanel />)

    const linkedRow = (await screen.findByText("A/43")).closest("tr")!
    fireEvent.click(within(linkedRow).getByRole("button", { name: "Acciones" }))
    expect(screen.getByRole("menuitem", { name: "Ver factura operativa" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /Editar|Eliminar/ })).not.toBeInTheDocument()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()

    const row = screen.getByText("A/42").closest("tr")!
    expect(within(row).getByText("Pendiente de clasificar")).toBeInTheDocument()
    const remove = () => {
      fireEvent.click(within(row).getByRole("button", { name: "Acciones" }))
      fireEvent.click(screen.getByRole("menuitem", { name: "Eliminar" }))
    }
    remove()
    expect(fetchInvoices).toHaveBeenCalledTimes(1)
    remove()
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo eliminar la factura")
    remove()
    expect(await screen.findByRole("status")).toHaveTextContent("Factura eliminada")
    await waitFor(() => expect(screen.queryByText("A/42")).not.toBeInTheDocument())
    expect(fetchInvoices).toHaveBeenNthCalledWith(3, `${url}/capture-1`, { method: "DELETE" })
  })

  it("combines date filters with search and resets pagination when filters change", async () => {
    const fetchInvoices = vi.fn(async () => Response.json({ invoices: [capture], total: 25 }))
    vi.stubGlobal("fetch", fetchInvoices)
    render(<AccountingPanel />)
    await screen.findByText("A/42")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    expect(screen.getByText("Página 2 de 2")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }))
    expect(screen.getByText("Página 1 de 2")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    fireEvent.change(screen.getByLabelText("Filtrar por mes"), { target: { value: "8" } })
    fireEvent.click(screen.getByLabelText("Filtrar también por año"))
    fireEvent.change(screen.getByLabelText("Año"), { target: { value: "2026" } })
    fireEvent.change(screen.getByPlaceholderText("Buscar factura, proveedor, NIF..."), { target: { value: " A/42 " } })
    await screen.findByText("A/42")
    expect(fetchInvoices).toHaveBeenLastCalledWith(`${url}?page=1&pageSize=20&search=A%2F42&month=8&year=2026`)
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtro" }))
    await screen.findByText("A/42")
    expect(fetchInvoices).toHaveBeenLastCalledWith(`${url}?page=1&pageSize=20&search=A%2F42`)
    expect(screen.getByLabelText("Año")).toBeDisabled()
  })

  it("exports the chosen upload date range, reports a failed export and releases the download URL", async () => {
    const fetchInvoices = vi.fn()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockResolvedValueOnce(new Response("xlsx"))
    vi.stubGlobal("fetch", fetchInvoices)
    const createObjectURL = vi.fn().mockReturnValue("blob:test-export")
    const revokeObjectURL = vi.fn()
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = revokeObjectURL
    })
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    render(<AccountingPanel />)
    await screen.findByText("No hay facturas capturadas.")
    fireEvent.change(screen.getByLabelText("Subida desde"), { target: { value: "2026-08-31" } })
    fireEvent.change(screen.getByLabelText("Subida hasta"), { target: { value: "2026-08-01" } })
    const exportButton = screen.getByRole("button", { name: "Exportar Excel" })
    expect(exportButton).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Subida desde"), { target: { value: "2026-08-01" } })
    fireEvent.change(screen.getByLabelText("Subida hasta"), { target: { value: "2026-08-31" } })
    fireEvent.click(exportButton)
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo generar el Excel")
    expect(download).not.toHaveBeenCalled()
    fireEvent.click(exportButton)

    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:test-export"))
    expect(fetchInvoices).toHaveBeenLastCalledWith("/api/gestoria/export?from=2026-08-01&to=2026-08-31")
    expect(download.mock.contexts[0]).toHaveAttribute("download", "fans-cashflow-gestoria-capturadas-2026-08-01-2026-08-31.xlsx")
  })

  it.each([
    ["capturaId", "capture-1", "/api/gestoria/facturas/capture-1/sugerencias"],
    ["facturaId", "invoice-1", "/api/inventario/facturas/invoice-1"],
  ])("opens a linked workflow from the %s URL and returns to the list on demand", async (parameter, id, expectedUrl) => {
    window.history.replaceState(null, "", `/gestoria?${parameter}=${id}`)
    const fetchInvoices = vi.fn(async (target: string) => {
      if (target === expectedUrl) return Response.json({ error: "Factura no disponible" }, { status: 404 })
      if (target.startsWith(`${url}?`)) return Response.json({ invoices: [capture], total: 1 })
      throw new Error(`Llamada inesperada: ${target}`)
    })
    vi.stubGlobal("fetch", fetchInvoices)
    render(<AccountingPanel />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Factura no disponible")
    if (parameter === "capturaId") {
      expect(fetchInvoices).toHaveBeenCalledWith(expectedUrl, expect.objectContaining({ signal: expect.any(AbortSignal) }))
    } else {
      expect(fetchInvoices).toHaveBeenCalledWith(expectedUrl)
    }
    fireEvent.click(screen.getByRole("button", { name: "Volver" }))
    expect(await screen.findByText("A/42")).toBeInTheDocument()
  })
})

describe("AccountingPanel duplicate warnings", () => {
  const duplicateAlert = "Posible duplicado: ya existe una captura con el mismo NIF y número"
  const duplicate = { ...capture, createdBy: { name: "Otra socia", email: "partner@example.com" } }

  beforeEach(() => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { id: "partner-1", role: "PARTNER" } }, status: "authenticated",
    } as any)
  })

  afterEach(() => vi.unstubAllGlobals())

  function mockDuplicateSave() {
    let writes = 0
    const fetchInvoices = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method) {
        writes++
        return writes === 1
          ? Response.json({ code: "ACCOUNTING_DUPLICATE", duplicates: [duplicate] }, { status: 409 })
          : Response.json({ alerts: [duplicateAlert] })
      }
      if (_url.includes("/proveedores")) return Response.json({ suppliers: [] })
      return Response.json({ invoices: [{ ...capture, alerts: writes > 1 ? [duplicateAlert] : [] }], total: 1 })
    })
    vi.stubGlobal("fetch", fetchInvoices)
    return fetchInvoices
  }

  async function editCapture() {
    await screen.findByText("A/42")
    fireEvent.click(screen.getByRole("button", { name: "Acciones" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))
  }

  it.each(["POST", "PATCH"])("warns before saving via %s and only continues on explicit duplicate confirmation", async (method) => {
    const fetchInvoices = mockDuplicateSave()
    render(<AccountingPanel />)
    await screen.findByText("A/42")
    if (method === "PATCH") {
      await editCapture()
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Leer factura" }))
      fireEvent.change(screen.getByLabelText(/^Fecha/), { target: { value: "2026-08-01" } })
      fireEvent.change(screen.getByLabelText("Factura Nº"), { target: { value: "A/42" } })
      fireEvent.change(screen.getByLabelText("NIF"), { target: { value: "B12345678" } })
    }
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    const notice = await screen.findByRole("alert")
    expect(notice).toHaveTextContent("No se ha guardado.")
    expect(notice).toHaveTextContent("Otra socia")
    expect(notice).toHaveTextContent("12.10 €")
    expect(notice).toHaveFocus()
    expect(screen.getByLabelText("Factura Nº")).toHaveValue("A/42")
    expect(screen.getByRole("link", { name: /Revisar captura existente/ })).toHaveAttribute("href", "/gestoria?capturaId=capture-1")
    expect(fetchInvoices.mock.calls.filter(([, init]) => init?.method)).toHaveLength(1)

    fireEvent.click(screen.getByRole("button", { name: /He revisado las coincidencias/ }))
    await screen.findByRole("status")
    const writes = fetchInvoices.mock.calls.filter(([, init]) => init?.method)
    expect(writes).toHaveLength(2)
    expect(writes[1][1]?.method).toBe(method)
    expect(JSON.parse(String(writes[1][1]?.body))).toMatchObject({ confirmedDuplicateIds: ["capture-1"] })
    expect(screen.getByText("Posible duplicado")).toBeInTheDocument()
  })

  it("allows abandoning a duplicate without retrying the write", async () => {
    const fetchInvoices = mockDuplicateSave()
    render(<AccountingPanel />)
    await editCapture()
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    await screen.findByRole("alert")
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await screen.findByText("A/42")
    expect(fetchInvoices.mock.calls.filter(([, init]) => init?.method)).toHaveLength(1)
  })

  it("invalidates the duplicate confirmation when the form changes", async () => {
    const fetchInvoices = mockDuplicateSave()
    render(<AccountingPanel />)
    await editCapture()
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    await screen.findByRole("alert")
    fireEvent.change(screen.getByLabelText("Factura Nº"), { target: { value: "A/43" } })
    expect(screen.queryByRole("button", { name: /He revisado las coincidencias/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Guardar factura" }))
    await screen.findByRole("status")
    const writes = fetchInvoices.mock.calls.filter(([, init]) => init?.method)
    expect(JSON.parse(String(writes[1][1]?.body))).not.toHaveProperty("confirmedDuplicateIds")
    expect(JSON.parse(String(writes[1][1]?.body))).toMatchObject({ invoiceNumber: "A/43" })
  })

  it("shows stored duplicate warnings in the list instead of hiding them behind a generic success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      invoices: [{ ...capture, alerts: [duplicateAlert] }], total: 1,
    })))
    render(<AccountingPanel />)
    expect(await screen.findByText("Posible duplicado")).toBeInTheDocument()
    fireEvent.click(screen.getByText("Posible duplicado"))
    expect(screen.getByText(duplicateAlert)).toBeVisible()
  })
})
