import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import AccountingCaptureLinkPanel from "../accounting-capture-link-panel"

const invoice = {
  id: "invoice-1", series: "A", number: "42", totalAmount: "121",
  supplier: { legalName: "Molino Norte", taxId: "B12345678" },
}
const capture = {
  id: "exact", date: "2026-10-04", invoiceNumber: "a-42",
  supplierOrCreditor: "Molino Norte", taxId: "B-12345678", invoiceTotal: "121",
  documentType: "MERCHANDISE_PURCHASE",
}

function renderPanel() {
  const onBack = vi.fn()
  const onComplete = vi.fn()
  render(<AccountingCaptureLinkPanel invoiceId={invoice.id} onBack={onBack} onComplete={onComplete} />)
  return { onBack, onComplete }
}

afterEach(() => vi.unstubAllGlobals())

it("recommends the exact invoice and NIF, filters unavailable captures, and links the manually selected one", async () => {
  const user = userEvent.setup()
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
  const fetchCaptures = vi.fn()
    .mockResolvedValueOnce(Response.json(invoice))
    .mockResolvedValueOnce(Response.json({ invoices: [
      { ...capture, id: "number-only", supplierOrCreditor: "Otro proveedor", taxId: "B87654321" },
      capture,
      { ...capture, id: "tax-only", invoiceNumber: "A-43" },
      { ...capture, id: "linked", supplierOrCreditor: "Ya vinculada", inventoryInvoice: { id: "invoice-2" } },
      { ...capture, id: "expense", supplierOrCreditor: "Gasto", documentType: "EXPENSE" },
      { ...capture, id: "other", supplierOrCreditor: "No coincide", invoiceNumber: "Z/103", taxId: "B87654321" },
    ] }))
    .mockResolvedValueOnce(Response.json({}))
  vi.stubGlobal("fetch", fetchCaptures)
  vi.stubGlobal("confirm", confirm)
  const { onComplete } = renderPanel()

  expect(await screen.findByRole("heading", { name: "Factura A/42" })).toBeInTheDocument()
  expect(screen.getAllByRole("radio")).toHaveLength(3)
  expect(screen.getByRole("radio", { name: /a-42 · Molino Norte/ })).toBeChecked()
  await user.click(screen.getByRole("radio", { name: /A-43/ }))
  const link = screen.getByRole("button", { name: "Confirmar vínculo" })
  await user.click(link)
  expect(fetchCaptures).toHaveBeenCalledTimes(2)
  await user.click(link)

  expect(fetchCaptures).toHaveBeenLastCalledWith("/api/inventario/facturas/invoice-1/captura", expect.objectContaining({
    method: "POST", body: JSON.stringify({ accountingInvoiceId: "tax-only" }),
  }))
  expect(onComplete).toHaveBeenCalledWith("Captura de gestoría vinculada")
})

it.each([
  { invoices: [], message: "No hay capturas compatibles sin vincular." },
  { accountingInvoice: { id: capture.id, invoiceNumber: "", reconciliationStatus: "LINKED" }, message: "Esta factura ya tiene vinculada la captura sin número." },
])("prevents linking when $message", async ({ accountingInvoice, invoices, message }) => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ ...invoice, series: "", accountingInvoice }))
    .mockResolvedValueOnce(Response.json({ invoices })))
  renderPanel()

  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.queryByRole("radio")).not.toBeInTheDocument()
  if (accountingInvoice) expect(screen.queryByRole("button", { name: "Confirmar vínculo" })).not.toBeInTheDocument()
  else expect(screen.getByRole("button", { name: "Confirmar vínculo" })).toBeDisabled()
})

it.each([
  { invoiceStatus: 404, capturesStatus: 200, message: "No se pudo cargar la factura operativa" },
  { invoiceStatus: 200, capturesStatus: 500, message: "No se pudieron cargar las capturas" },
])("allows going back after a failed lookup: $message", async ({ invoiceStatus, capturesStatus, message }) => {
  const user = userEvent.setup()
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json(invoice, { status: invoiceStatus }))
    .mockResolvedValueOnce(Response.json({}, { status: capturesStatus })))
  const { onBack } = renderPanel()

  expect(await screen.findByRole("alert")).toHaveTextContent(message)
  await user.click(screen.getByRole("button", { name: "Volver" }))
  expect(onBack).toHaveBeenCalledOnce()
})

it("keeps the number-only suggestion selected when the server rejects the link", async () => {
  const user = userEvent.setup()
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true))
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json(invoice))
    .mockResolvedValueOnce(Response.json({ invoices: [{ ...capture, supplierOrCreditor: "", taxId: "" }] }))
    .mockResolvedValueOnce(Response.json({}, { status: 409 })))
  const { onComplete } = renderPanel()

  await user.click(await screen.findByRole("button", { name: "Confirmar vínculo" }))
  expect(await screen.findByText("No se pudo vincular la captura")).toBeInTheDocument()
  expect(screen.getByRole("radio", { name: /Proveedor no identificado.*Sin NIF/ })).toBeChecked()
  expect(onComplete).not.toHaveBeenCalled()
})
