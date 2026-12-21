import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { canAccessAccounting } from "@/lib/accounting-invoices"
import {
  rankSupplierCandidates,
  scoreReceiptSuggestion,
  type AccountingCaptureForReconciliation,
  type ReconciliationReceipt,
  type ReconciliationSupplier,
} from "@/lib/accounting-reconciliation"
import { AccountingReconciliationStatus } from "@/lib/database-enums"
import { calculateReceiptAmounts } from "@/lib/receipt-amounts"
import { getFirstSearchParam } from "@/lib/request-params"

const accountingDecimalFields = [
  "exemptBase", "base21", "vat21", "base10", "vat10", "base4", "vat4", "base2", "vat2",
  "totalBase", "totalVat", "withholdingTax", "invoiceTotal",
] as const

function serializeCapture(capture: Record<string, unknown>) {
  const result: Record<string, unknown> = { ...capture }
  if (capture.date instanceof Date) result.date = capture.date.toISOString()
  for (const field of accountingDecimalFields) {
    const value = capture[field]
    result[field] = value == null ? 0 : Number(value)
  }
  delete result.supplier
  delete result.inventoryInvoice
  return result
}

function serializeReceipt(capture: AccountingCaptureForReconciliation, receipt: ReconciliationReceipt) {
  return {
    ...scoreReceiptSuggestion(capture, receipt),
    amounts: calculateReceiptAmounts(receipt),
    lines: receipt.lines.map((line) => ({
      productId: line.productId,
      receivedQuantity: Number(line.receivedQuantity),
      packageCount: Number(line.packageCount ?? 1),
      unitPrice: Number(line.unitPrice),
      batch: line.batch,
      dueDate: line.dueDate?.toISOString() || null,
      genericDescription: line.genericDescription,
      genericVatPercentage: line.genericVatPercentage == null ? null : Number(line.genericVatPercentage),
      product: line.product,
    })),
  }
}

export const GET = withAuth(async (request, session, context) => {
  if (!canAccessAccounting(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  const { id } = await context.params
  const requestedSupplierId = getFirstSearchParam(new URL(request.url).searchParams, "supplierId", "proveedorId")

  try {
    const capture = await prisma.accountingInvoice.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, legalName: true, taxId: true, billingAddress: true } },
        inventoryInvoice: {
          select: {
            id: true,
            series: true,
            number: true,
            workflowStatus: true,
            totalAmount: true,
            deliveryNotes: { select: { id: true, deliveryNoteCode: true, receivedAt: true } },
          },
        },
      },
    })
    if (!capture) return NextResponse.json({ error: "Factura de gestoría no encontrada" }, { status: 404 })

    const captureForMatching = capture as unknown as AccountingCaptureForReconciliation
    const suppliers = await prisma.supplier.findMany({
      select: { id: true, legalName: true, taxId: true, billingAddress: true },
    }) as ReconciliationSupplier[]
    const ranked = rankSupplierCandidates(captureForMatching, suppliers)
    const storedSupplier = capture.supplierId ? suppliers.find((supplier) => supplier.id === capture.supplierId) : undefined
    const exactSupplier = ranked.find((candidate) => candidate.reasons.includes("NIF coincidente"))?.supplier
    const nameMatches = ranked.filter((candidate) => candidate.reasons.includes("nombre coincidente"))
    const requestedSupplier = requestedSupplierId === null
      ? undefined
      : suppliers.find((candidate) => candidate.id === requestedSupplierId)
    if (requestedSupplierId !== null && !requestedSupplier) {
      return NextResponse.json({ error: "Proveedor no encontrado" }, { status: 400 })
    }
    // A name match only makes receipts available for review. Linking still checks
    // the tax ID and requires an explicit exception when it is missing/different.
    const supplier = requestedSupplier || exactSupplier || storedSupplier ||
      (nameMatches.length === 1 ? nameMatches[0].supplier : null)
    const rankedIds = new Set(ranked.map((candidate) => candidate.supplier.id))
    const supplierCandidates = [
      ...ranked.map((candidate) => ({ ...candidate.supplier, score: candidate.score, reasons: candidate.reasons })),
      ...suppliers.filter((candidate) => !rankedIds.has(candidate.id))
        .sort((left, right) => left.legalName.localeCompare(right.legalName))
        .map((candidate) => ({ ...candidate, score: 0, reasons: [] as string[] })),
    ]

    const receipts = !capture.inventoryInvoiceId && capture.documentType !== "EXPENSE" && supplier
      ? await prisma.receipt.findMany({
          where: { supplierId: supplier.id, invoiceId: null },
          orderBy: { receivedAt: "desc" },
          take: 100,
          include: {
            lines: {
              include: {
                product: {
                  select: {
                    code: true,
                    posDescription: true,
                    purchaseUnit: true,
                    isWeightBased: true,
                    purchaseVatPercentage: true,
                    vatPercentage: true,
                  },
                },
              },
            },
          },
        })
      : []

    const deliveryNotes = receipts.map((receipt) => serializeReceipt(captureForMatching, receipt))
    const suggestedReceiptIds = deliveryNotes
      .filter((receipt) => receipt.score >= 40)
      .sort((left, right) => right.score - left.score)
      .map((receipt) => receipt.id)
    const alerts: string[] = []
    if (!exactSupplier && !storedSupplier) alerts.push("No se encontró un proveedor del catálogo con el NIF de la captura")
    if (supplier && receipts.length === 0 && !capture.inventoryInvoiceId && capture.documentType !== "EXPENSE") alerts.push("No hay albaranes libres para este proveedor")
    if (capture.documentType === "EXPENSE") alerts.push("La captura está marcada como gasto y no debe vincularse a albaranes")

    let status = capture.reconciliationStatus || AccountingReconciliationStatus.UNLINKED
    if (requestedSupplierId === null && !capture.inventoryInvoiceId && capture.documentType === "EXPENSE" && status !== AccountingReconciliationStatus.NOT_APPLICABLE) {
      await prisma.accountingInvoice.updateMany({
        where: { id, inventoryInvoiceId: null },
        data: { reconciliationStatus: AccountingReconciliationStatus.NOT_APPLICABLE },
      })
      status = AccountingReconciliationStatus.NOT_APPLICABLE
    } else if (requestedSupplierId === null && !capture.inventoryInvoiceId && exactSupplier && receipts.length > 0 && status === AccountingReconciliationStatus.UNLINKED) {
      await prisma.accountingInvoice.updateMany({
        where: { id, reconciliationStatus: AccountingReconciliationStatus.UNLINKED },
        data: { supplierId: exactSupplier.id, reconciliationStatus: AccountingReconciliationStatus.SUGGESTED },
      })
      status = AccountingReconciliationStatus.SUGGESTED
    }

    const linkedInvoice = capture.inventoryInvoice
      ? {
          ...capture.inventoryInvoice,
          totalAmount: Number(capture.inventoryInvoice.totalAmount),
          deliveryNotes: capture.inventoryInvoice.deliveryNotes.map((deliveryNote) => ({
            ...deliveryNote,
            receivedAt: deliveryNote.receivedAt.toISOString(),
          })),
        }
      : null

    return NextResponse.json({
      capture: serializeCapture(capture as unknown as Record<string, unknown>),
      status,
      supplier,
      supplierCandidates,
      linkedInvoice,
      deliveryNotes,
      suggestedReceiptIds,
      totals: {
        invoiceBase: Number(capture.totalBase),
        invoiceVat: Number(capture.totalVat),
        invoiceTotal: Number(capture.invoiceTotal),
        availableReceiptBase: deliveryNotes.reduce((sum, receipt) => sum + receipt.baseTotal, 0),
        availableReceiptTotalWithTransport: deliveryNotes.reduce((sum, receipt) => sum + receipt.totalWithTransport, 0),
      },
      alerts: Array.from(new Set(alerts)),
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudieron obtener las sugerencias" }, { status: 500 })
  }
})
