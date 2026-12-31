import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import AccountingReconciliationPanel from "../accounting-reconciliation-panel"

describe("AccountingReconciliationPanel permissions", () => {
  afterEach(() => vi.unstubAllGlobals())

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        capture: { id: "capture-1", invoiceNumber: "A/42", taxId: "B12345678", supplierOrCreditor: "Proveedor", invoiceTotal: 10, totalBase: 8, totalVat: 2, documentType: "MERCHANDISE_PURCHASE" },
        status: "LINKED",
        supplier: { id: "supplier-1", legalName: "Proveedor", taxId: "B12345678", billingAddress: null },
        supplierCandidates: [],
        linkedInvoice: { id: "invoice-1", series: "A", number: "42", workflowStatus: "DRAFT", totalAmount: 10, deliveryNotes: [{ id: "receipt-1", deliveryNoteCode: "ALB-1", receivedAt: "2026-08-01T00:00:00.000Z" }] },
        deliveryNotes: [],
        suggestedReceiptIds: [],
        totals: { invoiceBase: 8, invoiceVat: 2, invoiceTotal: 10, availableReceiptBase: 0, availableReceiptTotalWithTransport: 0 },
        alerts: [],
      }),
    }))
  })

  it("does not render the unlink action for a non-admin reviewer", async () => {
    render(<AccountingReconciliationPanel captureId="capture-1" canUnlink={false} onBack={vi.fn()} onComplete={vi.fn()} />)

    expect(await screen.findByText("Factura operativa vinculada")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /desvincular/i })).not.toBeInTheDocument()
  })
})

describe("AccountingReconciliationPanel linking", () => {
  const capture = { id: "capture-1", invoiceNumber: "A/42", taxId: "B12345678", supplierOrCreditor: "Molino Norte", documentType: "MERCHANDISE_PURCHASE" }
  const supplier = { id: "supplier-1", legalName: "Molino Norte", taxId: "B12345678", score: 100 }
  const alternate = { id: "supplier-2", legalName: "Molino Sur", taxId: "B87654321", score: 30 }
  const data = {
    capture, status: "SUGGESTED", supplier, supplierCandidates: [supplier, alternate], linkedInvoice: null,
    deliveryNotes: [
      { id: "receipt-1", deliveryNoteCode: "ALB-001", receivedAt: "2026-10-04", lineCount: 1, amounts: { base: 100, vat: 21, transport: 0, total: 121 }, score: 30, reasons: [] },
    ],
    suggestedReceiptIds: [], totals: { invoiceBase: 100, invoiceVat: 21, invoiceTotal: 121 }, alerts: ["Revisar NIF"],
  }

  function renderPanel() {
    const onComplete = vi.fn()
    render(<AccountingReconciliationPanel captureId={capture.id} canUnlink onBack={vi.fn()} onComplete={onComplete} />)
    return onComplete
  }

  afterEach(() => vi.unstubAllGlobals())

  it("requires a receipt and a justification for a supplier mismatch, then links using the chosen options", async () => {
    const fetchSuggestions = vi.fn()
      .mockResolvedValueOnce(Response.json(data))
      .mockResolvedValueOnce(Response.json({
        ...data, supplier: alternate,
        deliveryNotes: [{ ...data.deliveryNotes[0], id: "receipt-2", deliveryNoteCode: "ALB-002" }],
      }))
      .mockResolvedValueOnce(Response.json({ alerts: ["Diferencia de céntimos"] }))
    vi.stubGlobal("fetch", fetchSuggestions)
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(true))
    const onComplete = renderPanel()

    const link = await screen.findByRole("button", { name: "Confirmar vinculación" })
    expect(link).toBeDisabled()
    expect(screen.getByText("Revisar NIF")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("checkbox", { name: /ALB-001/ }))
    fireEvent.change(screen.getByLabelText("Proveedor para vincular"), { target: { value: alternate.id } })
    const newReceipt = await screen.findByRole("checkbox", { name: /ALB-002/ })
    expect(screen.queryByRole("checkbox", { name: /ALB-001/ })).not.toBeInTheDocument()
    const updatedLink = screen.getByRole("button", { name: "Confirmar vinculación" })
    expect(updatedLink).toBeDisabled()
    expect(fetchSuggestions).toHaveBeenCalledWith(
      `/api/gestoria/facturas/capture-1/sugerencias?supplierId=${alternate.id}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    fireEvent.click(newReceipt)
    fireEvent.change(screen.getByLabelText("Motivo de excepción de proveedor"), { target: { value: "  Facturación centralizada  " } })
    fireEvent.change(screen.getByLabelText("Entidad de la factura vinculada"), { target: { value: "COFFEE_SHOP" } })
    fireEvent.click(screen.getByRole("checkbox", { name: "Incorporar transporte como línea de cargo" }))
    fireEvent.click(updatedLink)

    await waitFor(() => expect(onComplete).toHaveBeenCalled())
    expect(fetchSuggestions).toHaveBeenLastCalledWith("/api/gestoria/facturas/capture-1/vincular", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ receiptIds: ["receipt-2"], supplierId: alternate.id, entity: "COFFEE_SHOP", includeTransport: false, providerExceptionReason: "Facturación centralizada" }),
    }))
    expect(onComplete).toHaveBeenCalledWith("Factura vinculada con 1 incidencia(s)")
  })

  it("preserves the operational invoice after unlinking and does not send an empty reason", async () => {
    const fetchSuggestions = vi.fn()
      .mockResolvedValueOnce(Response.json({
        ...data, status: "ISSUE",
        linkedInvoice: { id: "invoice-1", series: "", number: "42", totalAmount: 121, workflowStatus: "ISSUE", deliveryNotes: [] },
      }))
      .mockResolvedValueOnce(Response.json({}, { status: 409 }))
      .mockResolvedValueOnce(Response.json({}))
    vi.stubGlobal("fetch", fetchSuggestions)
    vi.stubGlobal("prompt", vi.fn().mockReturnValueOnce("").mockReturnValue("  Asociación incorrecta  "))
    const onComplete = renderPanel()
    const unlink = await screen.findByRole("button", { name: "Desvincular conservando factura" })
    expect(screen.getByText("Albaranes: ninguno")).toBeInTheDocument()
    fireEvent.click(unlink)
    expect(fetchSuggestions).toHaveBeenCalledTimes(1)
    fireEvent.click(unlink)
    expect(await screen.findByText("No se pudo desvincular la factura")).toBeInTheDocument()
    fireEvent.click(unlink)

    await screen.findByRole("button", { name: "Desvincular conservando factura" })
    expect(fetchSuggestions).toHaveBeenLastCalledWith("/api/gestoria/facturas/capture-1/vinculo", expect.objectContaining({
      method: "DELETE", body: JSON.stringify({ reason: "Asociación incorrecta" }),
    }))
    expect(onComplete).toHaveBeenCalledWith("Vínculo eliminado; la factura operativa se conserva")
  })

  it("does not offer receipt reconciliation for expenses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      ...data, capture: { ...capture, documentType: "EXPENSE" }, supplierCandidates: [], status: "NOT_APPLICABLE",
    })))
    renderPanel()
    expect(await screen.findByText(/Esta captura está clasificada como gasto/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Confirmar vinculación" })).not.toBeInTheDocument()
  })

  it("does not display an unresolved candidate as if its receipts had been loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      ...data, supplier: null, deliveryNotes: [],
    })))
    renderPanel()
    expect(await screen.findByLabelText("Proveedor para vincular")).toHaveValue("")
    expect(screen.getByText("Selecciona un proveedor para consultar sus albaranes libres.")).toBeInTheDocument()
    expect(screen.queryByText("No hay albaranes libres para este proveedor.")).not.toBeInTheDocument()
  })

  it("refreshes the selected supplier instead of returning to the automatic match", async () => {
    const selectedData = { ...data, supplier: alternate }
    const fetchSuggestions = vi.fn().mockImplementation((url: string) => Promise.resolve(Response.json(
      url.includes("?supplierId=") ? selectedData : data,
    )))
    vi.stubGlobal("fetch", fetchSuggestions)
    renderPanel()
    fireEvent.change(await screen.findByLabelText("Proveedor para vincular"), { target: { value: alternate.id } })
    await waitFor(() => expect(screen.getByLabelText("Proveedor para vincular")).toHaveValue(alternate.id))
    fireEvent.click(screen.getByRole("button", { name: "Actualizar sugerencias" }))
    await screen.findByRole("button", { name: "Actualizar sugerencias" })
    expect(fetchSuggestions).toHaveBeenLastCalledWith(
      `/api/gestoria/facturas/capture-1/sugerencias?supplierId=${alternate.id}`, expect.any(Object),
    )
  })

  it("hides stale receipts on failure and retries the chosen supplier", async () => {
    const fetchSuggestions = vi.fn()
      .mockResolvedValueOnce(Response.json(data))
      .mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValueOnce(Response.json({ ...data, supplier: alternate, deliveryNotes: [] }))
    vi.stubGlobal("fetch", fetchSuggestions)
    renderPanel()
    fireEvent.change(await screen.findByLabelText("Proveedor para vincular"), { target: { value: alternate.id } })
    expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión")
    expect(screen.queryByRole("checkbox", { name: /ALB-001/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await screen.findByLabelText("Proveedor para vincular")
    expect(fetchSuggestions).toHaveBeenLastCalledWith(
      `/api/gestoria/facturas/capture-1/sugerencias?supplierId=${alternate.id}`, expect.any(Object),
    )
  })

  it("ignores an obsolete response when the capture changes", async () => {
    let resolveOld!: (value: Response) => void
    const oldResponse = new Promise<Response>((resolve) => { resolveOld = resolve })
    const fetchSuggestions = vi.fn()
      .mockReturnValueOnce(oldResponse)
      .mockResolvedValueOnce(Response.json({ ...data, capture: { ...capture, invoiceNumber: "NEW" } }))
    vi.stubGlobal("fetch", fetchSuggestions)
    const props = { canUnlink: true, onBack: vi.fn(), onComplete: vi.fn() }
    const { rerender } = render(<AccountingReconciliationPanel {...props} captureId="old" />)
    rerender(<AccountingReconciliationPanel {...props} captureId="new" />)
    expect(await screen.findByText("Factura NEW")).toBeInTheDocument()
    await act(async () => { resolveOld(Response.json(data)) })
    expect(screen.getByText("Factura NEW")).toBeInTheDocument()
    expect(fetchSuggestions.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it("keeps the original invoice details visible while selecting receipts and a different target entity, without new requests", async () => {
    const recordedCapture = {
      ...capture, date: "2026-10-04T00:00:00.000Z", createdAt: "2026-10-05T00:00:00.000Z",
      concept: "Harinas y portes", entity: "BAKERY", source: "OCR", paymentMethod: "Transferencia",
      base21: 100, vat21: 21, totalBase: 100, totalVat: 21, withholdingTax: 5, invoiceTotal: 116,
    }
    const fetchSuggestions = vi.fn().mockResolvedValueOnce(Response.json({ ...data, capture: recordedCapture }))
    vi.stubGlobal("fetch", fetchSuggestions)
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(false))
    const onComplete = renderPanel()
    const details = await screen.findByRole("region", { name: "Detalles de la factura capturada" })
    expect(within(details).getByText("Harinas y portes")).toBeInTheDocument()
    expect(within(details).getByText("4/10/2026")).toBeInTheDocument()
    expect(within(details).getByText("116.00 €")).toBeInTheDocument()
    expect(within(details).getByText("5.00 €")).toBeInTheDocument()
    const before = details.textContent
    fireEvent.click(screen.getByRole("checkbox", { name: /ALB-001/ }))
    fireEvent.change(screen.getByLabelText("Entidad de la factura vinculada"), { target: { value: "COFFEE_SHOP" } })
    fireEvent.click(screen.getByRole("checkbox", { name: "Incorporar transporte como línea de cargo" }))
    expect(details.textContent).toBe(before)
    expect(within(details).getByText("Obrador")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar vinculación" }))
    expect(fetchSuggestions).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
    expect(within(details).queryByRole("textbox")).not.toBeInTheDocument()
  })

  it.each(["linked", "expense"])("also shows the saved capture details in the %s state without offering new links", async (state) => {
    const body = {
      ...data,
      capture: { ...capture, concept: "Concepto guardado", documentType: state === "expense" ? "EXPENSE" : capture.documentType },
      linkedInvoice: state === "linked" ? { id: "invoice-1", series: "A", number: "42", totalAmount: 121, workflowStatus: "DRAFT", deliveryNotes: [] } : null,
    }
    const fetchSuggestions = vi.fn().mockResolvedValueOnce(Response.json(body))
    vi.stubGlobal("fetch", fetchSuggestions)
    renderPanel()
    const details = await screen.findByRole("region", { name: "Detalles de la factura capturada" })
    expect(within(details).getByText("Concepto guardado")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Confirmar vinculación" })).not.toBeInTheDocument()
    expect(fetchSuggestions).toHaveBeenCalledTimes(1)
  })
})
