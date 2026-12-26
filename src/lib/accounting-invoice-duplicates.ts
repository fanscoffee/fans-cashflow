import { Prisma } from "@/generated/prisma/client"
import {
  buildAccountingAmountWarnings,
  calculateAccountingTotals,
  comparableAccountingInvoiceNumber,
  normalizeAccountingInvoiceReference,
  normalizeAccountingTaxId,
  type AccountingInvoiceDuplicate,
  type AccountingInvoiceInput,
} from "@/lib/accounting-invoices"
import { toN } from "@/lib/money"

export class AccountingDuplicateError extends Error {
  readonly code = "ACCOUNTING_DUPLICATE"

  constructor(public readonly duplicates: AccountingInvoiceDuplicate[]) {
    super("Esta factura puede estar duplicada. Revisa las capturas existentes antes de guardar.")
  }
}

export async function lockAccountingCaptureIdentity(tx: Prisma.TransactionClient, input: AccountingInvoiceInput) {
  const taxId = normalizeAccountingTaxId(input.taxId)
  const reference = normalizeAccountingInvoiceReference(input.invoiceNumber)
  if (!taxId || !reference) return
  // Transaction-scoped, shared by POST and PATCH. ReadCommitted makes the
  // duplicate query after a wait see the capture committed by the other user.
  const key = JSON.stringify([taxId, reference])
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432103, hashtext(${key}))`)
}

export async function accountingCaptureWarnings(
  tx: Prisma.TransactionClient,
  input: AccountingInvoiceInput,
  excludeId?: string,
) {
  const alerts = [...buildAccountingAmountWarnings({ ...input, ...calculateAccountingTotals(input) })]
  const taxId = normalizeAccountingTaxId(input.taxId)
  const reference = normalizeAccountingInvoiceReference(input.invoiceNumber)
  if (!taxId || !reference) return alerts

  // taxId is normalized on persistence; use its existing index and compare
  // references in JS so separators/spaces do not hide duplicates.
  const candidates = await tx.accountingInvoice.findMany({
    where: { taxId, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: {
      id: true, invoiceNumber: true, supplierOrCreditor: true, date: true,
      invoiceTotal: true, createdAt: true,
      createdBy: { select: { name: true, email: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  const duplicates = candidates
    .filter((candidate) => normalizeAccountingInvoiceReference(candidate.invoiceNumber) === reference)
    .map((candidate): AccountingInvoiceDuplicate => ({
      ...candidate,
      date: candidate.date.toISOString(),
      createdAt: candidate.createdAt.toISOString(),
      invoiceTotal: toN(candidate.invoiceTotal),
    }))
  const confirmedIds = new Set(input.confirmedDuplicateIds)
  if (duplicates.some((duplicate) => !confirmedIds.has(duplicate.id))) {
    throw new AccountingDuplicateError(duplicates)
  }
  if (duplicates.length) alerts.push("Posible duplicado: ya existe una captura con el mismo NIF y número")

  // An operational invoice can legitimately have its accounting capture.
  // Keep this as information, not a demand to create a second capture.
  const operationalCandidates = await tx.invoice.findMany({
    where: {
      OR: [
        { issuerTaxId: { in: [taxId, input.taxId.trim().toUpperCase()] } },
        { supplier: { taxId } },
      ],
    },
    select: { id: true, series: true, number: true, issuerTaxId: true, supplier: { select: { taxId: true } } },
  })
  if (operationalCandidates.some((candidate) =>
    [candidate.issuerTaxId, candidate.supplier.taxId].map(normalizeAccountingTaxId).includes(taxId) &&
    comparableAccountingInvoiceNumber(candidate.series, candidate.number) === reference
  )) {
    alerts.push("Posible duplicado: ya existe una factura operativa con el mismo NIF y número; revisa si debes vincular la captura existente")
  }
  return Array.from(new Set(alerts))
}
