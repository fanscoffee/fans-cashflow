import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { GET, POST } from "../route"
import { PATCH as confirmInvoice } from "../[id]/conformar/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    invoice: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    supplier: { findUnique: vi.fn() }, product: { findMany: vi.fn() }, receipt: { findMany: vi.fn(), updateMany: vi.fn() },
    creditor: { upsert: vi.fn() }, paymentAttachment: { findFirst: vi.fn() },
    userPaymentAssignment: { findFirst: vi.fn() }, monthlyClose: { findUnique: vi.fn() }, auditEvent: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const url = "http://localhost/api/inventario/facturas"
const context = { params: Promise.resolve({ id: "invoice-1" }) }
const productLine = {
  productId: "flour", lineType: "PRODUCTO", description: "Harina", quantity: 2, discountAmount: 0,
  unitPrice: 50, netUnitPrice: 50, taxableBase: 100, vatAmount: 21, lineTotal: 121,
}
const invoice = {
  supplierId: "supplier-1", recipientTaxId: "B09711078", number: "42", issueDate: "2026-10-04",
  issuerLegalName: "Molino Norte", issuerTaxId: "B12345678", issuerBillingAddress: "Calle Norte",
  netTotal: 100, discountTotal: 0, totalVat: 21, surchargeTotal: 0, withholdingTotal: 0, totalAmount: 121,
  lines: [productLine],
}
const stored = {
  id: "invoice-1", creditorId: "creditor-1", creditor: { id: "creditor-1" },
  entity: "BAKERY", workflowStatus: "DRAFT", totalAmount: "121", issueDate: new Date("2026-10-04"),
  updatedAt: new Date("2026-10-04T10:00:00Z"), confirmedById: "creator-1", confirmedAt: new Date("2026-10-04T09:00:00Z"),
}
const confirmation = { entity: "BAKERY", confirmedAmount: 121 }

function request(method: string, data?: object, path = "") {
  return new NextRequest(url + path, { method, body: data && JSON.stringify(data) })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } })
  db.supplier.findUnique.mockResolvedValue({ id: invoice.supplierId, legalName: invoice.issuerLegalName, taxId: "B-12345678" })
  db.product.findMany.mockResolvedValue([{ id: "flour" }])
  db.receipt.findMany.mockResolvedValue([{ lines: [{ productId: "flour", receivedQuantity: 3, unitPrice: 50 }] }])
  db.creditor.upsert.mockResolvedValue(stored.creditor)
  db.invoice.create.mockImplementation(async ({ data }) => ({ id: stored.id, ...data }))
  db.receipt.updateMany.mockResolvedValue({ count: 1 })
  db.paymentAttachment.findFirst.mockResolvedValue({ id: "attachment-1" })
  db.invoice.updateMany.mockResolvedValue({ count: 1 })
  db.$transaction.mockImplementation(async (run) => run(db))
})

it.each(["", "?search=A&proveedorId=supplier-1&estado=CONFIRMADA&page=2&pageSize=500"])("lists invoices using filtering and pagination: %s", async (query) => {
  db.invoice.findMany.mockResolvedValue([stored])
  db.invoice.count.mockResolvedValue(101)
  const result = await GET(request("GET", undefined, query))
  const page = query ? 2 : 1
  const pageSize = query ? 100 : 20
  expect(await result.json()).toMatchObject({ invoices: [{ id: stored.id }], total: 101, page, pageSize })
  expect(db.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: query ? { supplierId: invoice.supplierId, status: "CONFIRMADA", OR: expect.arrayContaining([{ series: { contains: "A", mode: "insensitive" } }]) } : {},
    skip: (page - 1) * pageSize, take: pageSize,
  }))
})

it.each([
  [GET, "GET"], [POST, "POST"],
] as const)("%s does not access invoices with an employee account", async (handler, method) => {
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await handler(request(method, method === "POST" ? invoice : undefined))).status).toBe(403)
  expect(db.invoice.findMany).not.toHaveBeenCalled()
  expect(db.invoice.create).not.toHaveBeenCalled()
})

it("keeps a new invoice in draft, links each receipt once and records discrepancies against its lines", async () => {
  const extended = {
    ...invoice, series: " A ", entity: "OBRADOR", operationDate: "2026-10-04", dueDate: "2026-11-04",
    orderNumber: "OR-42", orderDate: "2026-10-01", deliveryCenter: "Obrador",
    deliveryNoteReference: "ALB-001", deliveryNoteDate: "2026-10-02", paymentMethod: "Banco", notes: "Entregado",
    receiptIds: ["receipt-1", "receipt-1"], paidAmount: 0,
    lines: [{
      ...productLine, supplierReference: "HAR-001", itemCode: "10", unitOfMeasure: "kg", originalFormat: "Saco",
      discountPercentage: 0, vatRate: 21, batch: "LOTE-1", dueDate: "2027-01-04",
    }],
    taxes: [{ type: "IVA", percentage: 21, taxableBase: 100, taxAmount: 21 }],
  }
  const result = await POST(request("POST", extended))
  expect(result.status).toBe(201)
  const message = "Diferencia con albarán: cantidad factura 2 vs albarán 3"
  expect(await result.json()).toMatchObject({
    alerts: [message], invoice: {
      id: stored.id, creditorId: "creditor-1", entity: "BAKERY", workflowStatus: "DRAFT", series: "A",
      paymentStatus: "PENDIENTE", paidAmount: null, paymentDate: null, dueDate: "2026-11-04T00:00:00.000Z",
      lines: { create: [{ productId: "flour", batch: "LOTE-1", validationAlert: message }] },
      taxes: { create: extended.taxes },
    },
  })
  expect(db.receipt.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["receipt-1"] }, invoiceId: null }, data: { invoiceId: stored.id } })
  expect(db.creditor.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { supplierId: invoice.supplierId } }))
})

it("saves a charge-only draft without receipts or discrepancy alerts", async () => {
  db.product.findMany.mockResolvedValueOnce([])
  const result = await POST(request("POST", { ...invoice, lines: [{ ...productLine, productId: null, lineType: "CARGO", description: "Transporte" }] }))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({
    alerts: [],
    invoice: { paymentMethod: null, notes: null, paidAmount: null, lines: { create: [{ productId: null, description: "Transporte", dueDate: null, validationAlert: null }] } },
  })
  expect(db.receipt.updateMany).not.toHaveBeenCalled()
})

it.each([
  [{ recipientTaxId: "" }, "El CIF receptor debe ser B09711078"],
  [{ issuerTaxId: "B87654321" }, "El NIF del emisor no coincide con el proveedor"],
  [{ paidAmount: 1 }, "Ya no se registran importes pagados de facturas"],
  [{ paidAmount: 122 }, "Ya no se registran importes pagados de facturas"],
  [{ paymentDate: "2026-10-10" }, "Ya no se registran fechas de pago de facturas"],
  [{ paymentStatus: "PAGADA" }, 'Invalid input: expected "PENDIENTE"'],
  [{ confirmedAmount: 121, withheldAmount: 2, withholdingReason: "Retención" }, "El importe conformado y retenido no puede superar el total"],
  [{ withheldAmount: 2 }, "La retención debe tener un motivo"],
])("rejects inconsistent invoice input before saving", async (override, error) => {
  const result = await POST(request("POST", { ...invoice, ...override }))
  expect(result.status).toBe(400)
  expect((await result.json()).error).toBe(error)
  expect(db.invoice.create).not.toHaveBeenCalled()
})

it("rejects missing suppliers, duplicates, unavailable receipts and unknown catalog products", async () => {
  db.supplier.findUnique.mockResolvedValueOnce(null)
  expect((await POST(request("POST", invoice))).status).toBe(400)
  db.invoice.findUnique.mockResolvedValueOnce({ id: "duplicate" })
  expect((await POST(request("POST", invoice))).status).toBe(409)
  db.receipt.findMany.mockResolvedValueOnce([])
  expect((await POST(request("POST", { ...invoice, receiptIds: ["receipt-1"] }))).status).toBe(409)
  db.product.findMany.mockResolvedValueOnce([])
  expect((await POST(request("POST", invoice))).status).toBe(400)
  expect(db.invoice.create).not.toHaveBeenCalled()
})

it("fails the draft transaction if a receipt was linked concurrently", async () => {
  db.receipt.updateMany.mockResolvedValue({ count: 0 })
  const result = await POST(request("POST", { ...invoice, receiptIds: ["receipt-1"] }))
  expect(result.status).toBe(500)
  expect(await result.json()).toEqual({ error: "Los albaranes cambiaron durante el alta" })
})

it.each([
  [{}, "CONFIRMED"],
  [{ confirmedAmount: 100, withheldAmount: 21, withholdingReason: "Revisar portes", sourceReference: "cotejo" }, "PARTIALLY_CONFIRMED"],
] as const)("confirms only the allocated amount on an attached invoice and audits its status", async (override, workflowStatus) => {
  const input = { ...confirmation, ...override }
  db.invoice.findUnique.mockResolvedValueOnce(stored).mockResolvedValueOnce({ ...stored, workflowStatus })
  const result = await confirmInvoice(request("PATCH", input, "/invoice-1/conformar"), context)
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({ id: stored.id, workflowStatus })
  expect(db.invoice.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: stored.id, workflowStatus: "DRAFT", updatedAt: stored.updatedAt },
    data: expect.objectContaining({ workflowStatus, confirmedAmount: input.confirmedAmount, confirmedById: "admin-1", confirmedAt: expect.any(Date) }),
  }))
  expect(db.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ actorId: "admin-1", action: "FACTURA_CONFORMADA", recordId: stored.id }),
  }))
})

it.each([
  { record: null, amount: 121, status: 404, error: "Factura no encontrada" },
  { record: { ...stored, creditorId: null }, amount: 121, status: 409, error: "La factura no tiene acreedor asociado" },
  { record: { ...stored, creditor: null }, amount: 121, status: 409, error: "La factura no tiene acreedor asociado" },
  { record: { ...stored, entity: "COFFEE_SHOP" }, amount: 121, status: 409, error: "La entidad no coincide con la factura" },
  { record: { ...stored, workflowStatus: "CONFIRMED" }, amount: 121, status: 409, error: "La factura no está disponible para conformarse" },
  { record: { ...stored, workflowStatus: "PARTIALLY_CONFIRMED" }, amount: 121, status: 409, error: "La factura no está disponible para conformarse" },
  { record: { ...stored, workflowStatus: "VOID" }, amount: 121, status: 409, error: "La factura no está disponible para conformarse" },
  { record: stored, amount: 121, attachmentMissing: true, status: 409, error: "La factura necesita un adjunto antes de conformarse" },
  { record: stored, amount: 122, status: 409, error: "El importe conformado y retenido supera el total de la factura" },
  { record: stored, amount: 120, status: 409, error: "El importe debe distribuir exactamente el total de la factura" },
  { record: stored, amount: 100, withheld: 21, status: 400, error: "La retención debe tener un motivo" },
])("does not conform an invoice when validation fails: $error", async ({ record, status, error, amount, withheld, attachmentMissing }) => {
  db.invoice.findUnique.mockResolvedValue(record)
  if (attachmentMissing) db.paymentAttachment.findFirst.mockResolvedValue(null)
  const result = await confirmInvoice(request("PATCH", { ...confirmation, confirmedAmount: amount, withheldAmount: withheld }, "/invoice-1/conformar"), context)
  expect(result.status).toBe(status)
  expect(await result.json()).toEqual({ error })
  expect(db.invoice.updateMany).not.toHaveBeenCalled()
})

it("does not audit a confirmation if the state changed inside the transaction", async () => {
  db.invoice.findUnique.mockResolvedValue(stored)
  db.invoice.updateMany.mockResolvedValue({ count: 0 })
  const result = await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)
  expect(result.status).toBe(409)
  expect(await result.json()).toMatchObject({ code: "INVOICE_CHANGED" })
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})

it.each(["ADMIN", "PARTNER", "SOCIO"])("validates a linked invoice as %s and records the actual actor and time without changing document or payment data", async (role) => {
  auth.mockResolvedValue({ user: { id: "validator-1", role } })
  const record = { ...stored, accountingInvoice: { id: "capture-1" }, confirmedById: "creator-1", paidAmount: 50, paymentStatus: "PARCIAL" }
  db.invoice.findUnique.mockResolvedValueOnce(record).mockResolvedValueOnce({ ...record, workflowStatus: "CONFIRMED" })
  const response = await confirmInvoice(request("PATCH", { ...confirmation, updatedAt: stored.updatedAt.toISOString() }, "/invoice-1/conformar"), context)
  expect(response.status).toBe(200)
  const data = db.invoice.updateMany.mock.calls[0][0].data
  expect(data).toMatchObject({ workflowStatus: "CONFIRMED", confirmedById: "validator-1", confirmedAt: expect.any(Date) })
  for (const field of ["totalAmount", "paidAmount", "paymentStatus", "paymentDate", "supplierId", "lines", "deliveryNotes", "accountingInvoice"]) {
    expect(data).not.toHaveProperty(field)
  }
  expect(db.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      actorId: "validator-1",
      before: expect.objectContaining({ confirmedById: "creator-1", workflowStatus: "DRAFT" }),
      after: expect.objectContaining({ confirmedById: "validator-1", confirmedAt: data.confirmedAt.toISOString() }),
    }),
  }))
})

it.each(["EMPLOYEE", "EMPLEADO", "BAKERY"])("rejects validation by %s even with an explicit authorization assignment", async (role) => {
  auth.mockResolvedValue({ user: { id: "employee-1", role } })
  db.userPaymentAssignment.findFirst.mockResolvedValue({ id: "assignment" })
  expect((await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)).status).toBe(403)
  expect(db.invoice.findUnique).not.toHaveBeenCalled()
  expect(db.invoice.updateMany).not.toHaveBeenCalled()
})

it("still requires the AUTHORIZE function for a partner when assignments have been configured", async () => {
  auth.mockResolvedValue({ user: { id: "partner-1", role: "PARTNER" } })
  db.invoice.findUnique.mockResolvedValue(stored)
  db.userPaymentAssignment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "another-authorizer" })
  expect((await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)).status).toBe(403)
  expect(db.invoice.updateMany).not.toHaveBeenCalled()
})

it("rejects a stale reviewed version before changing anything", async () => {
  db.invoice.findUnique.mockResolvedValue({ ...stored, updatedAt: new Date("2026-10-05") })
  const response = await confirmInvoice(request("PATCH", { ...confirmation, updatedAt: stored.updatedAt.toISOString() }, "/invoice-1/conformar"), context)
  expect(response.status).toBe(409)
  expect(await response.json()).toMatchObject({ code: "INVOICE_CHANGED" })
  expect(db.$transaction).not.toHaveBeenCalled()
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})

it("does not validate in a closed period or without a session", async () => {
  db.invoice.findUnique.mockResolvedValue(stored)
  db.monthlyClose.findUnique.mockResolvedValue({ status: "CLOSED" })
  expect((await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)).status).toBe(409)
  auth.mockResolvedValue(null)
  expect((await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)).status).toBe(401)
  expect(db.invoice.updateMany).not.toHaveBeenCalled()
})

it("reports an audit failure instead of claiming validation succeeded", async () => {
  db.invoice.findUnique.mockResolvedValue(stored)
  db.auditEvent.create.mockRejectedValue(new Error("audit failed"))
  expect((await confirmInvoice(request("PATCH", confirmation, "/invoice-1/conformar"), context)).status).toBe(500)
  expect(db.$transaction).toHaveBeenCalledOnce()
})
