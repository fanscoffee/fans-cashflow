import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextRequest } from "next/server"
import { afterEach, expect, it, vi } from "vitest"
import { GET as getDeliveryNotes } from "@/app/api/inventario/facturas/albaranes/route"
import { PaymentDocumentType } from "@/lib/database-enums"
import { extractDocument } from "@/lib/document-ocr"
import { emptyInvoiceDraft, emptyInvoiceLine } from "@/lib/invoice-ocr"
import InvoiceForm, { type InvoiceFormData } from "../invoice-form"

const { findReceipts } = vi.hoisted(() => ({ findReceipts: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { receipt: { findMany: findReceipts } } }))
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "partner-1", role: "SOCIO" } }) }))
vi.mock("@/lib/document-ocr", () => ({ extractDocument: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

it("shows each reception's base, VAT and total before linking and sums the selected receptions", async () => {
  const user = userEvent.setup()
  const supplier = { id: "supplier-1", legalName: "Proveedor Uno", taxId: "B12345678" }
  const receivedAt = new Date("2026-10-01T12:00:00Z")
  findReceipts.mockResolvedValue([
    {
      id: "receipt-1",
      deliveryNoteCode: "ALB-001",
      receivedAt,
      transportCost: "2.50",
      lines: [
        { productId: "flour", receivedQuantity: "2.5", unitPrice: "4", product: { purchaseVatPercentage: "4", vatPercentage: "10" } },
        { productId: "coffee", receivedQuantity: "1", unitPrice: "20", product: { purchaseVatPercentage: null, vatPercentage: "10" } },
        { productId: null, receivedQuantity: "2", unitPrice: "5", product: null, genericVatPercentage: "21" },
      ],
    },
    {
      id: "receipt-2",
      deliveryNoteCode: "ALB-002",
      receivedAt,
      transportCost: "0",
      lines: [
        { productId: "bread", receivedQuantity: "2", unitPrice: "4", product: { purchaseVatPercentage: "0", vatPercentage: "4" } },
      ],
    },
  ])
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input, "http://localhost")
    if (url.pathname.endsWith("/albaranes")) return getDeliveryNotes(new NextRequest(url))
    if (url.pathname.endsWith("/proveedores")) return Response.json({ suppliers: [supplier] })
    return Response.json({ products: [] })
  }))

  render(<InvoiceForm onCancel={vi.fn()} onSubmit={vi.fn()} saving={false} />)

  await screen.findByRole("option", { name: /Proveedor Uno/ })
  await user.selectOptions(screen.getByRole("combobox", { name: /^Proveedor/ }), supplier.id)

  const first = await screen.findByRole("checkbox", { name: /ALB-001/ })
  const second = screen.getByRole("checkbox", { name: /ALB-002/ })
  expect(first).toHaveAccessibleName(/Base 40\.00 € IVA 4\.50 € Transporte 2\.50 € Total 47\.00 €/)
  expect(second).toHaveAccessibleName(/Base 8\.00 € IVA 0\.00 € Total 8\.00 €/)

  await user.click(first)
  await user.click(second)
  expect(screen.getByRole("status")).toHaveTextContent("Albaranes seleccionados (2)")
  expect(screen.getByRole("status")).toHaveTextContent("Base 48.00 €")
  expect(screen.getByRole("status")).toHaveTextContent("IVA 4.50 €")
  expect(screen.getByRole("status")).toHaveTextContent("Total 55.00 €")

  await user.click(first)
  expect(screen.getByRole("status")).toHaveTextContent("Total 8.00 €")
})

const supplier = { id: "mill", legalName: "Molino Norte", taxId: "B12345674", billingAddress: "Calle Norte 12" }
const product = { id: "flour", code: "MP-001", posDescription: "Harina", purchaseUnit: "saco", baseStockUnit: "kg" }
const draftWithAttachment: InvoiceFormData = {
  ...emptyInvoiceDraft(),
  supplierId: supplier.id,
  entity: "BAKERY",
  documentType: PaymentDocumentType.MERCHANDISE_PURCHASE,
  invoiceFile: null,
  confirmConAttachment: true,
  existingAttachment: true,
  confirmedAmount: "",
  withheldAmount: "0",
  withholdingReason: "",
  sourceReference: "",
  paymentStatus: "PENDIENTE",
  paidAmount: "",
  receiptIds: [],
  recipientTaxId: "B09711078",
  number: "0042",
  issueDate: "2026-10-04",
  issuerLegalName: supplier.legalName,
  issuerTaxId: supplier.taxId,
  issuerBillingAddress: supplier.billingAddress,
}

function mockInvoiceCatalogs() {
  const fetchCatalogs = vi.fn(async (input: string) => {
    const { pathname } = new URL(input, "http://localhost")
    if (pathname.endsWith("/proveedores")) return Response.json({ suppliers: [supplier] })
    if (pathname.endsWith("/productos")) return Response.json({ products: [product] })
    if (pathname.endsWith("/albaranes")) return Response.json({ deliveryNotes: [] })
    throw new Error(`Llamada inesperada: ${input}`)
  })
  vi.stubGlobal("fetch", fetchCatalogs)
  return fetchCatalogs
}

it("corrects a draft invoice and submits the item, freight and VAT while retaining its attachment", async () => {
  const user = userEvent.setup()
  const fetchCatalogs = mockInvoiceCatalogs()
  const onSubmit = vi.fn().mockResolvedValue(true)
  render(<InvoiceForm initialValues={{ ...draftWithAttachment, recipientTaxId: "B22222222" }} invoiceId="invoice-42" onCancel={vi.fn()} onSubmit={onSubmit} saving={false} />)

  await screen.findByRole("option", { name: /Molino Norte/ })
  expect(fetchCatalogs).toHaveBeenCalledWith("/api/inventario/facturas/albaranes?supplierId=mill&invoiceId=invoice-42")
  expect(screen.getByText("Adjunto existente")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: /^Faltan \d+ campos$/ })).toBeDisabled()
  const recipient = screen.getByRole("textbox", { name: /^CIF receptor/ })
  recipient.scrollIntoView = vi.fn()
  await user.click(screen.getByRole("button", { name: /^CIF receptor: debe ser/ }))
  expect(recipient).toHaveFocus()
  fireEvent.change(recipient, { target: { value: "b09711078" } })
  expect(recipient).toHaveValue("B09711078")

  await user.selectOptions(screen.getByRole("combobox", { name: /^Entidad/ }), "COFFEE_SHOP")
  await user.click(screen.getByPlaceholderText("Buscar producto..."))
  await user.click(screen.getByRole("option", { name: /MP-001.*Harina/ }))
  expect(screen.getByLabelText("U.Medida")).toHaveValue("saco")
  const quantity = screen.getByRole("spinbutton", { name: /^Cantidad/ })
  fireEvent.change(quantity, { target: { value: "" } })
  expect(screen.getByRole("button", { name: "Línea 1: cantidad" })).toBeInTheDocument()
  fireEvent.change(quantity, { target: { value: "2" } })
  fireEvent.change(screen.getByRole("spinbutton", { name: "Precio unitario" }), { target: { value: "20" } })
  fireEvent.change(screen.getByLabelText("Lote"), { target: { value: "L-42" } })
  fireEvent.change(screen.getByLabelText("Caducidad"), { target: { value: "2027-01-04" } })

  await user.click(screen.getByRole("button", { name: "+ Cargo" }))
  fireEvent.change(screen.getByRole("textbox", { name: /^Descripción cargo/ }), { target: { value: "Portes" } })
  fireEvent.change(screen.getAllByRole("spinbutton", { name: /^Cantidad/ })[1], { target: { value: "1" } })
  fireEvent.change(screen.getAllByRole("spinbutton", { name: "Total línea" })[1], { target: { value: "5" } })
  const taxSection = within(screen.getByRole("heading", { name: "Impuestos" }).closest("section")!)
  await user.click(taxSection.getByRole("button", { name: "+ Impuesto" }))
  fireEvent.change(taxSection.getByRole("spinbutton", { name: "%" }), { target: { value: "10" } })
  fireEvent.change(taxSection.getByRole("spinbutton", { name: "Base" }), { target: { value: "45" } })
  fireEvent.change(taxSection.getByRole("spinbutton", { name: "Cuota" }), { target: { value: "4.5" } })
  fireEvent.change(screen.getByLabelText("Total neto"), { target: { value: "45" } })
  fireEvent.change(screen.getByLabelText("Total IVA"), { target: { value: "4.5" } })
  fireEvent.change(screen.getByLabelText("Importe total"), { target: { value: "49.5" } })

  await user.click(screen.getByRole("button", { name: "Confirmar factura" }))
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    number: "0042", entity: "COFFEE_SHOP", recipientTaxId: "B09711078", existingAttachment: true, invoiceFile: null,
    netTotal: "45", totalVat: "4.5", totalAmount: "49.5",
    lines: [
      expect.objectContaining({ productId: product.id, description: "Harina", unitOfMeasure: "saco", quantity: "2", unitPrice: "20", batch: "L-42", dueDate: "2027-01-04" }),
      expect.objectContaining({ lineType: "CARGO", description: "Portes", quantity: "1", lineTotal: "5" }),
    ],
    taxes: [{ type: "IVA", percentage: "10", taxableBase: "45", taxAmount: "4.5" }],
  }))
})

it("clears the inventory link when a draft line is corrected to a generic expense", async () => {
  const user = userEvent.setup()
  mockInvoiceCatalogs()
  const onSubmit = vi.fn().mockResolvedValue(true)
  const draft = {
    ...draftWithAttachment,
    lines: [{ ...emptyInvoiceLine(), productId: product.id, description: product.posDescription, quantity: "1" }],
  }
  render(<InvoiceForm initialValues={draft} onCancel={vi.fn()} onSubmit={onSubmit} saving={false} />)
  expect(await screen.findByDisplayValue("MP-001 - Harina")).toBeInTheDocument()
  await user.selectOptions(screen.getByRole("combobox", { name: "Tipo *" }), PaymentDocumentType.EXPENSE)
  await user.selectOptions(screen.getByRole("combobox", { name: "Tipo" }), "PRODUCTO_GENERICO")
  expect(screen.queryByPlaceholderText("Buscar producto...")).not.toBeInTheDocument()
  const corrections = {
    "Número factura *": "0043", "Fecha expedición *": "2026-10-05", Vencimiento: "2026-11-05",
    "Forma de pago": "Transferencia", "Descripción *": "Revisión de báscula",
    "Ref. proveedor": "SERV-43", "Base imponible": "50", "IVA %": "21", "Cuota IVA": "10.5", "Total línea": "60.5", "Importe total": "60.5",
  }
  for (const [label, value] of Object.entries(corrections)) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
  }
  await user.click(screen.getByRole("button", { name: "Confirmar factura" }))
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    documentType: PaymentDocumentType.EXPENSE, number: "0043", issueDate: "2026-10-05", dueDate: "2026-11-05", paymentMethod: "Transferencia", totalAmount: "60.5",
    lines: [expect.objectContaining({
      lineType: "PRODUCTO_GENERICO", productId: "", description: "Revisión de báscula", supplierReference: "SERV-43",
      taxableBase: "50", vatRate: "21", vatAmount: "10.5", lineTotal: "60.5",
    })],
  }))
})

it("distinguishes unreadable PDFs and images and matches the supplier when OCR succeeds on retry", async () => {
  const user = userEvent.setup()
  mockInvoiceCatalogs()
  vi.mocked(extractDocument)
    .mockResolvedValueOnce("  ")
    .mockRejectedValueOnce(new Error("Imagen ilegible"))
    .mockResolvedValueOnce("Número factura: 8406\nFecha de factura: 04/10/2026\nCIF: B-12345674\nNIF Cliente: B09711078\nTotal factura: 44,00 €")
  const { container } = render(<InvoiceForm onCancel={vi.fn()} onSubmit={vi.fn()} saving={false} />)
  await screen.findByRole("option", { name: /Molino Norte/ })
  const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]')!
  const pdf = new File(["factura"], "factura.pdf", { type: "application/pdf" })
  await user.upload(fileInput, pdf)
  expect(await screen.findByText(/No se pudo leer el PDF/)).toBeInTheDocument()
  await user.upload(fileInput, new File(["factura"], "factura.jpg", { type: "image/jpeg" }))
  expect(await screen.findByText(/No se pudo leer documento/)).toBeInTheDocument()
  await user.upload(fileInput, pdf)
  expect(await screen.findByText("Documento leído")).toBeInTheDocument()
  expect(screen.queryByText(/No se pudo leer/)).not.toBeInTheDocument()
  expect(screen.getByRole("combobox", { name: /^Proveedor/ })).toHaveValue(supplier.id)
  expect(screen.getByLabelText(/^CIF receptor/)).toHaveValue("B09711078")
  expect(screen.getByLabelText(/^Número factura/)).toHaveValue("8406")
})
