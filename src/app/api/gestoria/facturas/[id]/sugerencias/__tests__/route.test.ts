import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    accountingInvoice: { findUnique: vi.fn(), updateMany: vi.fn() },
    supplier: { findMany: vi.fn() },
    receipt: { findMany: vi.fn() },
  },
}))
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))

import { GET } from "../route"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { Prisma } from "@/generated/prisma/client"

const context = { params: Promise.resolve({ id: "capture-1" }) }
const request = new Request("http://localhost/api/gestoria/facturas/capture-1/sugerencias") as unknown as NextRequest
const capture = {
  id: "capture-1",
  date: new Date("2026-08-01T00:00:00.000Z"),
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
  documentType: null,
  reconciliationStatus: "UNLINKED",
  supplierId: null,
  inventoryInvoiceId: null,
  alerts: null,
  supplier: null,
  inventoryInvoice: null,
}
const supplier = { id: "supplier-1", legalName: "Proveedor Uno", taxId: "B12345678", billingAddress: "Calle Mayor 1" }
const receipt = {
  id: "receipt-1",
  deliveryNoteCode: "ALB-1",
  supplierId: "supplier-1",
  receivedAt: new Date("2026-08-01T00:00:00.000Z"),
  transportCost: 0,
  lines: [{ productId: "product-1", receivedQuantity: 2, unitPrice: 5, batch: null, dueDate: null, product: { code: "P-1", posDescription: "Harina", purchaseUnit: "kg", purchaseVatPercentage: 21 } }],
}

describe("GET /api/gestoria/facturas/[id]/sugerencias", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue(capture as any)
    vi.mocked(prisma.supplier.findMany).mockResolvedValue([supplier] as any)
    vi.mocked(prisma.receipt.findMany).mockResolvedValue([receipt] as any)
    vi.mocked(prisma.accountingInvoice.updateMany).mockResolvedValue({ count: 1 } as any)
  })

  it("resolves the supplier, scores free receipts and marks a suggestion", async () => {
    const response = await GET(request, context)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      status: "SUGGESTED",
      supplier: { id: "supplier-1" },
      suggestedReceiptIds: ["receipt-1"],
      deliveryNotes: [{
        id: "receipt-1",
        score: 80,
        totalWithTransport: 10,
        amounts: { base: 10, vat: expect.closeTo(2.1), transport: 0, total: 12.1 },
      }],
    })
    expect(prisma.accountingInvoice.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { supplierId: "supplier-1", reconciliationStatus: "SUGGESTED" } }))
  })

  it("rejects unauthorized users", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee-1", role: "EMPLEADO" } } as any)

    expect((await GET(request, context)).status).toBe(403)
    expect(prisma.accountingInvoice.findUnique).not.toHaveBeenCalled()
  })

  it("marks expense captures as not applicable instead of suggesting receptions", async () => {
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue({ ...capture, documentType: "EXPENSE" } as any)

    const response = await GET(request, context)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({ status: "NOT_APPLICABLE", deliveryNotes: [], suggestedReceiptIds: [] })
    expect(prisma.accountingInvoice.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { reconciliationStatus: "NOT_APPLICABLE" } }))
  })

  it.each(["", "B87654321"])("lists free receipts for a unique exact name match without trusting tax ID %s", async (taxId) => {
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue({
      ...capture, supplierOrCreditor: "PROVEEDOR UNO", taxId,
    } as any)
    const response = await GET(request, context)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      supplier: { id: supplier.id }, deliveryNotes: [{ id: receipt.id }], status: "UNLINKED",
    })
    expect(prisma.receipt.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { supplierId: supplier.id, invoiceId: null },
    }))
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })

  it("uses the explicitly selected supplier rather than the automatic tax-ID match, without persisting the preview", async () => {
    const alternate = { ...supplier, id: "supplier-2", legalName: "Otro proveedor", taxId: "B87654321" }
    vi.mocked(prisma.supplier.findMany).mockResolvedValue([supplier, alternate] as any)
    vi.mocked(prisma.receipt.findMany).mockResolvedValue([{ ...receipt, supplierId: alternate.id }] as any)
    const selectedRequest = new Request(`${request.url}?supplierId=${alternate.id}`) as NextRequest

    const response = await GET(selectedRequest, context)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      supplier: { id: alternate.id },
      supplierCandidates: expect.arrayContaining([expect.objectContaining({ id: alternate.id, score: 0 })]),
    })
    expect(prisma.receipt.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { supplierId: alternate.id, invoiceId: null },
    }))
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })

  it("does not guess between suppliers with the same name and exposes the catalog for manual selection", async () => {
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue({ ...capture, taxId: "" } as any)
    vi.mocked(prisma.supplier.findMany).mockResolvedValue([
      supplier, { ...supplier, id: "supplier-2", taxId: "B87654321" },
      { ...supplier, id: "supplier-3", legalName: "Sin coincidencia", taxId: "B11223344" },
    ] as any)

    const body = await (await GET(request, context)).json()
    expect(body.supplier).toBeNull()
    expect(body.deliveryNotes).toEqual([])
    expect(body.supplierCandidates).toHaveLength(3)
    expect(prisma.receipt.findMany).not.toHaveBeenCalled()
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })

  it("can preview a stored supplier even if it is not an automatic candidate", async () => {
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue({
      ...capture, taxId: "", supplierOrCreditor: "OCR incompleto", supplierId: supplier.id,
    } as any)
    const body = await (await GET(request, context)).json()
    expect(body.supplier.id).toBe(supplier.id)
    expect(body.supplierCandidates).toContainEqual(expect.objectContaining({ id: supplier.id, score: 0 }))
    expect(body.deliveryNotes).toHaveLength(1)
  })

  it("rejects an unknown selected supplier without querying receipts or updating the capture", async () => {
    const response = await GET(new Request(`${request.url}?supplierId=missing`) as NextRequest, context)
    expect(response.status).toBe(400)
    expect(prisma.receipt.findMany).not.toHaveBeenCalled()
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })

  it.each([
    { documentType: "EXPENSE" },
    { inventoryInvoiceId: "invoice-1" },
  ])("does not expose free receipts for non-linkable captures: %o", async (fields) => {
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue({ ...capture, ...fields } as any)
    const response = await GET(new Request(`${request.url}?supplierId=${supplier.id}`) as NextRequest, context)
    expect(response.status).toBe(200)
    expect((await response.json()).deliveryNotes).toEqual([])
    expect(prisma.receipt.findMany).not.toHaveBeenCalled()
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })

  it("already returns the stored invoice details for display without another query or a new write", async () => {
    const stored = {
      ...capture, concept: "Mercancía y portes", source: "OCR", entity: "COFFEE_SHOP",
      createdAt: new Date("2026-08-03T10:00:00.000Z"),
      base21: new Prisma.Decimal("10"), vat21: new Prisma.Decimal("2.09"),
      withholdingTax: new Prisma.Decimal("1"), invoiceTotal: new Prisma.Decimal("11.09"),
      otherVatTaxes: [{ percentage: 5.5, taxableBase: 10, taxAmount: 0.55 }],
    }
    vi.mocked(prisma.accountingInvoice.findUnique).mockResolvedValue(stored as any)
    const response = await GET(new Request(`${request.url}?supplierId=${supplier.id}`) as NextRequest, context)
    expect(response.status).toBe(200)
    expect((await response.json()).capture).toMatchObject({
      date: "2026-08-01T00:00:00.000Z", concept: "Mercancía y portes", source: "OCR", entity: "COFFEE_SHOP",
      createdAt: "2026-08-03T10:00:00.000Z", paymentMethod: "TRANSFERENCIA",
      base21: 10, vat21: 2.09, withholdingTax: 1, invoiceTotal: 11.09,
      otherVatTaxes: [{ percentage: 5.5, taxableBase: 10, taxAmount: 0.55 }],
    })
    expect(prisma.accountingInvoice.findUnique).toHaveBeenCalledOnce()
    expect(prisma.accountingInvoice.updateMany).not.toHaveBeenCalled()
  })
})
