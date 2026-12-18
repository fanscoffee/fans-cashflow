import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { useSession } from "next-auth/react"
import { extractDocument } from "@/lib/document-ocr"
import InvoicesPanel from "../invoices-panel"

vi.mock("next-auth/react", () => ({ useSession: vi.fn() }))
vi.mock("@/lib/document-ocr", () => ({ extractDocument: vi.fn() }))

const invoicesUrl = "/api/inventario/facturas"
const supplier = { id: "supplier", legalName: "Molino Norte", taxId: "B12345678", billingAddress: "Calle Norte 10" }
const product = { id: "flour", code: "HAR-001", posDescription: "Harina", purchaseUnit: "SACO", baseStockUnit: "kg" }
const invoice = {
  id: "invoice-1", series: "A", number: "42", issueDate: "2026-10-04", workflowStatus: "ISSUE",
  status: "REGISTRADA", paymentStatus: "PARCIAL", totalAmount: "121", alerts: ["Revisar el total"],
  supplier, _count: { lines: 2, deliveryNotes: 1 },
}
const capture = { id: "capture-1", invoiceNumber: "A/43", reconciliationStatus: "LINKED" }
const linked = { ...invoice, id: "invoice-2", series: "", number: "43", workflowStatus: "CONFIRMED", paymentStatus: "PAGADA", alerts: null, accountingInvoice: capture }
const fee = {
  id: "cargo", productId: null, lineType: "CARGO", supplierReference: null, itemCode: null,
  description: "Portes", unitOfMeasure: null, originalFormat: null, quantity: 1, discountPercentage: null,
  discountAmount: 0, unitPrice: 40, netUnitPrice: 40, taxableBase: 40, vatRate: null, vatAmount: 8.4,
  lineTotal: 48.4, batch: null, dueDate: null,
}
const goods = {
  ...fee, id: "goods", lineType: "PRODUCTO_GENERICO", description: "Harina a granel", quantity: 3,
  unitOfMeasure: "kg", supplierReference: "REC-20", vatRate: 21, taxableBase: 60, vatAmount: 12.6, lineTotal: 72.6,
}
const detail = {
  ...invoice, entity: "BAKERY", documentType: "MERCHANDISE_PURCHASE", confirmedAmount: null, withheldAmount: null,
  operationDate: null, dueDate: "2026-11-04", paymentDate: null, orderNumber: "P-1",
  deliveryCenter: "Obrador", deliveryNoteReference: "ALB-001", paymentMethod: "Transferencia", paidAmount: 50,
  issuerLegalName: supplier.legalName, issuerTaxId: supplier.taxId, issuerBillingAddress: supplier.billingAddress,
  netTotal: 100, discountTotal: 0, totalVat: 21, surchargeTotal: 0, withholdingTotal: 0, notes: "Sin observaciones",
  deliveryNotes: [{ id: "receipt-1", deliveryNoteCode: "ALB-001", receivedAt: "2026-10-04" }],
  lines: [fee, goods],
  taxes: [{ type: "IVA", percentage: 21, taxableBase: 100, taxAmount: 21 }],
  attachments: [{ id: "pdf", fileName: "factura.pdf", mimeType: "application/pdf" }],
}

function renderPanel(role = "ADMIN") {
  vi.mocked(useSession).mockReturnValue({
    data: { user: { id: "user-1", role }, expires: "2027-01-01" }, status: "authenticated", update: vi.fn(),
  })
  return render(<InvoicesPanel />)
}

async function openActions(user: ReturnType<typeof userEvent.setup>, reference: string) {
  const row = (await screen.findByText(reference)).closest("tr")!
  await user.click(within(row).getByRole("button", { name: "Acciones" }))
  return screen.getByRole("menu")
}

function updateField(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it("paginates invoices, renders their statuses and resets to page one when the search changes", async () => {
  const user = userEvent.setup()
  const fetchInvoices = vi.fn(async (input: string) => {
    const { searchParams } = new URL(input, "http://localhost")
    if (searchParams.has("search")) return Response.json({ invoices: [] })
    if (searchParams.get("page") === "2") return Response.json({ invoices: [linked], total: 25 })
    return Response.json({
      invoices: [
        invoice,
        { ...linked, id: "part", number: "50", workflowStatus: "PARTIALLY_CONFIRMED", accountingInvoice: { ...capture, reconciliationStatus: "CON_INCIDENCIA" } },
        { ...linked, id: "void", number: "51", workflowStatus: "ANULADA", status: "ANULADA", paymentStatus: "PENDIENTE", accountingInvoice: null },
        { ...linked, id: "suggested", number: "52", workflowStatus: undefined, accountingInvoice: { ...capture, reconciliationStatus: "SUGERIDA" } },
        { ...linked, id: "draft", number: "53", workflowStatus: "DRAFT", accountingInvoice: { ...capture, reconciliationStatus: "NOT_APPLICABLE" } },
      ],
      total: 25,
    })
  })
  vi.stubGlobal("fetch", fetchInvoices)
  renderPanel("PARTNER")

  expect(await screen.findByRole("row", { name: /A\/42.*Incidencia.*Parcial.*121.00 €/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /50.*Parcialmente conformada.*Vinculada con incidencia/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /51.*Anulada.*Pendiente/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /52.*Sin estado.*Sugerencia disponible/ })).toBeInTheDocument()
  expect(screen.getByRole("row", { name: /53.*Borrador.*No aplica/ })).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled()
  await user.click(screen.getByRole("button", { name: "Siguiente" }))
  expect(await screen.findByRole("link", { name: "Vinculada" })).toHaveAttribute("href", "/gestoria?capturaId=capture-1")
  expect(screen.getByText("Página 2 de 2")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled()
  await user.click(screen.getByRole("button", { name: "Anterior" }))
  expect(await screen.findByText("A/42")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Siguiente" }))
  await screen.findByText("43")
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar facturas operativas" }), { target: { value: "F-999" } })
  expect(await screen.findByText("No hay facturas.")).toBeInTheDocument()
  expect(fetchInvoices).toHaveBeenLastCalledWith(`${invoicesUrl}?page=1&pageSize=20&search=F-999`)
})

it("opens linked invoices in detail without exposing edit or delete", async () => {
  const user = userEvent.setup()
  const fetchInvoices = vi.fn()
    .mockResolvedValueOnce(Response.json({ invoices: [linked], total: 1 }))
    .mockResolvedValueOnce(Response.json({
      ...detail, ...linked, documentType: "EXPENSE", deliveryNotes: [], paymentMethod: null,
      accountingInvoice: { ...capture, invoiceNumber: "" },
    }))
  vi.stubGlobal("fetch", fetchInvoices)
  renderPanel()

  const menu = await openActions(user, "43")
  expect(within(menu).queryByRole("menuitem", { name: /Editar|Eliminar|Resolver/ })).not.toBeInTheDocument()
  await user.click(within(menu).getByRole("menuitem", { name: "Ver factura" }))
  expect(await screen.findByRole("heading", { name: "Factura 43" })).toBeInTheDocument()
  expect(screen.getByText("Tipo: Gasto / servicio")).toBeInTheDocument()
  expect(screen.getByText("Sin número · Vinculada")).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Volver a la captura" })).toHaveAttribute("href", "/gestoria?capturaId=capture-1")
  expect(screen.queryByRole("button", { name: /Editar|Eliminar/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Volver" }))
  expect(screen.getByRole("heading", { name: "Facturas operativas" })).toBeInTheDocument()
})

it("leaves an incident unchanged until a reason is confirmed, then sends it without changing amounts", async () => {
  const user = userEvent.setup()
  const fetchInvoices = vi.fn()
    .mockResolvedValueOnce(Response.json({ invoices: [invoice], total: 1 }))
    .mockResolvedValueOnce(Response.json(detail))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ invoices: [{ ...invoice, workflowStatus: "CONFIRMED", alerts: [] }], total: 1 }))
  vi.stubGlobal("fetch", fetchInvoices)
  vi.stubGlobal("prompt", vi.fn().mockReturnValueOnce(null).mockReturnValue("  Importes cotejados  "))
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  renderPanel("PARTNER")
  const menu = await openActions(user, "A/42")
  expect(within(menu).queryByRole("menuitem", { name: "Editar" })).not.toBeInTheDocument()
  await user.click(within(menu).getByRole("menuitem", { name: "Resolver incidencia" }))
  expect(fetchInvoices).toHaveBeenCalledTimes(1)
  await user.click(within(await openActions(user, "A/42")).getByRole("menuitem", { name: "Ver factura" }))

  expect(await screen.findByText("Revisar el total")).toBeInTheDocument()
  expect(screen.getByRole("cell", { name: "Harina a granel" })).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Vincular una captura existente" })).toHaveAttribute("href", "/gestoria?facturaId=invoice-1")
  const resolve = screen.getByRole("button", { name: "Resolver incidencia" })
  await user.click(resolve)
  expect(fetchInvoices).toHaveBeenCalledTimes(2)
  await user.click(resolve)

  expect(await screen.findByRole("status")).toHaveTextContent("Incidencia resuelta")
  expect(fetchInvoices).toHaveBeenNthCalledWith(3, `${invoicesUrl}/invoice-1/resolver-incidencia`, expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ reason: "Importes cotejados" }),
  }))
  expect(await screen.findByRole("row", { name: /Conformada.*Parcial.*121.00 €/ })).toBeInTheDocument()
})

it("keeps a failed delete visible and removes the invoice once the server accepts it", async () => {
  const user = userEvent.setup()
  const fetchInvoices = vi.fn()
    .mockResolvedValueOnce(Response.json({ invoices: [invoice], total: 1 }))
    .mockResolvedValueOnce(Response.json({ error: "Factura con pagos" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ invoices: [], total: 0 }))
  vi.stubGlobal("fetch", fetchInvoices)
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
  renderPanel()
  const remove = async () => user.click(within(await openActions(user, "A/42")).getByRole("menuitem", { name: "Eliminar" }))
  await remove()
  expect(fetchInvoices).toHaveBeenCalledTimes(1)
  await remove()
  expect(await screen.findByRole("alert")).toHaveTextContent("Factura con pagos")
  expect(screen.getByText("A/42")).toBeInTheDocument()
  await remove()
  expect(await screen.findByRole("status")).toHaveTextContent("Factura eliminada")
  expect(await screen.findByText("No hay facturas.")).toBeInTheDocument()
  expect(fetchInvoices).toHaveBeenNthCalledWith(3, `${invoicesUrl}/invoice-1`, { method: "DELETE" })
})

it("prefills an editable invoice, keeps its existing attachment and confirms the amended data", async () => {
  const user = userEvent.setup()
  const fetchInvoices = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith(`${invoicesUrl}?`)) return Response.json({ invoices: [invoice], total: 1 })
    if (url === `${invoicesUrl}/invoice-1` && !init) return Response.json(detail)
    if (url === `${invoicesUrl}/invoice-1` && init?.method === "PATCH") return Response.json({ invoice, alerts: ["Una alerta"] })
    if (url === `${invoicesUrl}/invoice-1/conformar`) return Response.json({})
    if (url.startsWith("/api/inventario/proveedores?")) return Response.json({ suppliers: [supplier] })
    if (url === `${invoicesUrl}/productos`) return Response.json({ products: [product] })
    if (url.startsWith(`${invoicesUrl}/albaranes?`)) return Response.json({ deliveryNotes: [] })
    throw new Error(`Llamada inesperada: ${url}`)
  })
  vi.stubGlobal("fetch", fetchInvoices)
  renderPanel()

  await user.click(within(await openActions(user, "A/42")).getByRole("menuitem", { name: "Editar" }))
  expect(await screen.findByRole("heading", { name: "Editar factura" })).toBeInTheDocument()
  expect(await screen.findByRole("option", { name: /Molino Norte/ })).toBeInTheDocument()
  expect(screen.getByText("Adjunto existente")).toBeInTheDocument()
  expect(screen.getByLabelText(/^Número factura/)).toHaveValue("42")
  expect(screen.getByLabelText("Vencimiento")).toHaveValue("2026-11-04")
  expect(screen.getByLabelText("Importe pagado")).toHaveValue(50)
  updateField("Observaciones", "Revisada")
  updateField(/^Descripción cargo/, "Transporte")
  await user.click(screen.getByRole("button", { name: "+ Impuesto" }))
  const taxes = screen.getByRole("heading", { name: "Impuestos" }).closest("section")!
  await user.selectOptions(within(taxes).getAllByRole("combobox")[1], "IRPF")
  fireEvent.change(within(taxes).getAllByLabelText("%")[1], { target: { value: "15" } })
  await user.click(within(taxes).getAllByRole("button", { name: "Eliminar" })[0])
  await user.click(screen.getByRole("button", { name: "Confirmar factura" }))

  expect(await screen.findByRole("status")).toHaveTextContent("Factura guardada con 1 alerta(s)")
  expect(fetchInvoices).toHaveBeenCalledWith(`${invoicesUrl}/albaranes?supplierId=supplier&invoiceId=invoice-1`)
  const request = fetchInvoices.mock.calls.find(([url, init]) => url.endsWith("/invoice-1") && init?.method === "PATCH")
  expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({
    notes: "Revisada", existingAttachment: true, invoiceFile: null, receiptIds: ["receipt-1"],
    lines: [{ lineType: "CARGO", description: "Transporte" }, { lineType: "PRODUCTO_GENERICO" }],
    taxes: [{ type: "IRPF", percentage: "15" }],
  })
  expect(fetchInvoices).toHaveBeenCalledWith(`${invoicesUrl}/invoice-1/conformar`, expect.objectContaining({
    method: "PATCH",
    body: JSON.stringify({ entity: "BAKERY", confirmedAmount: 121, withheldAmount: 0, withholdingReason: "", sourceReference: "" }),
  }))
  expect(fetchInvoices.mock.calls.some(([url]) => url === "/api/pagos/adjuntos")).toBe(false)
})

it("saves a PDF-based invoice, uploads its attachment, and only then requests confirmation", async () => {
  const user = userEvent.setup()
  vi.mocked(extractDocument).mockResolvedValue([
    "Factura", supplier.legalName, supplier.taxId, "Calle Norte 10, Madrid", "Fecha de Factura: 04/10/2026",
    "CIF/NIF: B09711078", "Número de Factura: A/44", "Total Neto: 100,00", "Total IVA: 21,00", "Total Bruto: 121,00",
  ].join("\n"))
  const fetchInvoices = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith(`${invoicesUrl}?`)) return Response.json({ invoices: [], total: 0 })
    if (url.startsWith("/api/inventario/proveedores?")) return Response.json({ suppliers: [supplier] })
    if (url === `${invoicesUrl}/productos`) return Response.json({ products: [product] })
    if (url.startsWith(`${invoicesUrl}/albaranes?`)) return Response.json({ deliveryNotes: [] })
    if (url === invoicesUrl && init?.method === "POST") return Response.json({ invoice: { id: "new" } }, { status: 201 })
    if (url === "/api/pagos/adjuntos" || url === `${invoicesUrl}/new/conformar`) return Response.json({})
    throw new Error(`Llamada inesperada: ${url}`)
  })
  vi.stubGlobal("fetch", fetchInvoices)
  const { container } = renderPanel()
  await screen.findByText("No hay facturas.")
  await user.click(screen.getByRole("button", { name: "+ Nueva factura" }))
  await screen.findByRole("option", { name: /Molino Norte/ })

  const file = new File(["factura"], "factura.pdf", { type: "application/pdf" })
  await user.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, file)
  expect(await screen.findByText("Documento leído")).toBeInTheDocument()
  expect(screen.getByRole("combobox", { name: /^Proveedor/ })).toHaveValue(supplier.id)
  expect(screen.getByLabelText(/^Número factura/)).toHaveValue("44")
  updateField(/^Razón social/, supplier.legalName)
  updateField(/^Domicilio fiscal/, supplier.billingAddress)
  await user.click(screen.getByRole("button", { name: "+ Producto" }))
  expect(screen.getAllByRole("button", { name: /^Línea \d+: producto$/ }).length).toBeGreaterThan(0)
  for (const removeLine of screen.getAllByRole("button", { name: "Eliminar línea" }).reverse()) await user.click(removeLine)
  await user.click(screen.getByRole("button", { name: "+ Cargo" }))
  updateField(/^Descripción cargo/, "Transporte")
  updateField(/^Cantidad/, "1")
  await user.click(screen.getByRole("button", { name: "Confirmar factura" }))

  expect(await screen.findByRole("status")).toHaveTextContent("Factura guardada")
  const writes = fetchInvoices.mock.calls.filter(([, init]) => init?.method)
  expect(writes.map(([url, init]) => [url, init?.method])).toEqual([
    [invoicesUrl, "POST"], ["/api/pagos/adjuntos", "POST"], [`${invoicesUrl}/new/conformar`, "PATCH"],
  ])
  expect(JSON.parse(String(writes[0][1]?.body))).toMatchObject({
    supplierId: supplier.id, series: "A", number: "44", recipientTaxId: "B09711078",
    lines: [{ lineType: "CARGO", quantity: "1", description: "Transporte" }],
  })
  const attachment = writes[1][1]?.body as FormData
  expect(attachment.get("invoiceId")).toBe("new")
  expect(attachment.get("file")).toEqual(file)
})
