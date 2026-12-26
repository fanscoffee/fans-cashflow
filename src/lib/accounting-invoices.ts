import { z } from "zod"
import { AccountingReconciliationStatus, PaymentDocumentType, PaymentEntity, UserRole, parsePaymentDocumentType, parsePaymentEntity, type DatabasePaymentDocumentType, type DatabasePaymentEntity } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { normalizeTaxId } from "@/lib/invoices"
import { toN } from "@/lib/money"
import type { InvoiceDraft } from "@/lib/invoice-ocr"

function normalizeMoneyInput(value: unknown) {
  return value == null || (typeof value === "string" && !value.trim()) ? 0 : typeof value === "string" ? value.replace(",", ".") : value
}

const money = z.preprocess(normalizeMoneyInput, z.coerce.number().finite().nonnegative())
const requiredMoney = z.preprocess((value) => typeof value === "string" && !value.trim() ? undefined : normalizeMoneyInput(value), z.coerce.number().finite().nonnegative())

const otherVatTaxSchema = z.object({
  percentage: z.preprocess(normalizeMoneyInput, z.coerce.number()
    .min(0.01, "El porcentaje de IVA debe estar entre 0,01 y 100")
    .max(100, "El porcentaje de IVA debe estar entre 0,01 y 100")
    .multipleOf(0.01, "El porcentaje de IVA admite hasta dos decimales")),
  taxableBase: requiredMoney,
  taxAmount: money.optional(),
})
const storedOtherVatTaxes = z.array(otherVatTaxSchema.required({ taxAmount: true }))

export type AccountingVatTax<T = number> = {
  percentage: T
  taxableBase: T
  taxAmount: T
}

export function readOtherVatTaxes(value: unknown): AccountingVatTax[] {
  const parsed = storedOtherVatTaxes.safeParse(value)
  return parsed.success ? parsed.data : []
}

function isValidDateOnly(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const dateOnly = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida").refine(isValidDateOnly, "Fecha no válida")

export const accountingInvoiceSchema = z.object({
  date: dateOnly,
  invoiceNumber: z.string().trim().max(120).default(""),
  supplierOrCreditor: z.string().trim().max(255).default(""),
  taxId: z.string().trim().max(64).default(""),
  concept: z.string().trim().max(160).default(""),
  exemptBase: money,
  base21: money,
  vat21: money,
  base10: money,
  vat10: money,
  base4: money,
  vat4: money,
  base2: money,
  vat2: money,
  otherVatTaxes: z.array(otherVatTaxSchema).default([]),
  totalBase: money,
  totalVat: money,
  withholdingTax: money,
  invoiceTotal: requiredMoney,
  paymentMethod: z.string().trim().max(80).default(""),
  ocrText: z.string().max(500_000).default(""),
  source: z.enum(["OCR", "MANUAL"]).default("MANUAL"),
  confirmedDuplicateIds: z.array(z.string().trim().min(1)).max(500).default([]),
  entity: z.string().default(PaymentEntity.BAKERY).transform((value, context) => {
    const parsed = parsePaymentEntity(value)
    if (!parsed) {
      context.addIssue({ code: "custom", message: "Entidad no válida" })
      return z.NEVER
    }
    return parsed
  }),
  documentType: z.string().default(PaymentDocumentType.EXPENSE).transform((value, context) => {
    const parsed = parsePaymentDocumentType(value)
    if (!parsed) {
      context.addIssue({ code: "custom", message: "Tipo de documento no válido" })
      return z.NEVER
    }
    return parsed
  }),
}).transform((invoice) => ({
  ...invoice,
  otherVatTaxes: invoice.otherVatTaxes.map(({ percentage, taxableBase, taxAmount }) => {
    const base = roundMoney(taxableBase)
    return {
      percentage,
      taxableBase: base,
      taxAmount: invoice.source === "OCR" && taxAmount !== undefined
        ? roundMoney(taxAmount)
        : calculateVat(base, percentage),
    }
  }),
}))

export type AccountingInvoiceInput = z.infer<typeof accountingInvoiceSchema>

export interface AccountingInvoiceDuplicate {
  id: string
  invoiceNumber: string
  supplierOrCreditor: string
  date: string
  invoiceTotal: number
  createdAt: string
  createdBy: { name: string | null; email: string } | null
}

export interface AccountingDuplicateWarning {
  formSnapshot: string
  duplicates: AccountingInvoiceDuplicate[]
}

export const ACCOUNTING_ROLES = [UserRole.ADMIN, UserRole.PARTNER] as const

export function canAccessAccounting(role: string) {
  return hasAnyRole(role, ACCOUNTING_ROLES)
}

export interface AccountingInvoiceFormData {
  date: string
  invoiceNumber: string
  supplierOrCreditor: string
  taxId: string
  concept: string
  exemptBase: string
  base21: string
  vat21: string
  base10: string
  vat10: string
  base4: string
  vat4: string
  base2: string
  vat2: string
  otherVatTaxes: AccountingVatTax<string>[]
  totalBase: string
  totalVat: string
  withholdingTax: string
  invoiceTotal: string
  paymentMethod: string
  ocrText: string
  source: "OCR" | "MANUAL"
  entity: DatabasePaymentEntity
  documentType: DatabasePaymentDocumentType
}

export type AccountingAmountInput = {
  exemptBase?: unknown
  base21?: unknown
  vat21?: unknown
  base10?: unknown
  vat10?: unknown
  base4?: unknown
  vat4?: unknown
  base2?: unknown
  vat2?: unknown
  otherVatTaxes?: AccountingVatTax<number | string>[]
  withholdingTax?: unknown
}

function amountValue(value: unknown) {
  const parsed = typeof value === "string" ? Number(value.replace(",", ".")) : toN(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calculateVat(base: unknown, rate: number) {
  const cents = Math.round(amountValue(base) * 100)
  const basisPoints = Math.round(rate * 100)
  // Split the multiplication to round half cents exactly, even for large bases.
  const whole = Math.trunc(cents / 10_000) * basisPoints
  const remainder = Math.round((cents % 10_000) * basisPoints / 10_000)
  return (whole + remainder) / 100
}

export function calculateAccountingTotals(input: AccountingAmountInput) {
  const otherVatTaxes = input.otherVatTaxes ?? []
  const totalBase = roundMoney(
    amountValue(input.exemptBase) +
    amountValue(input.base21) +
    amountValue(input.base10) +
    amountValue(input.base4) +
    amountValue(input.base2) +
    otherVatTaxes.reduce((sum, tax) => sum + amountValue(tax.taxableBase), 0)
  )
  const totalVat = roundMoney(
    amountValue(input.vat21) +
    amountValue(input.vat10) +
    amountValue(input.vat4) +
    amountValue(input.vat2) +
    otherVatTaxes.reduce((sum, tax) => sum + amountValue(tax.taxAmount), 0)
  )
  const invoiceTotal = roundMoney(totalBase + totalVat - amountValue(input.withholdingTax))
  return { totalBase, totalVat, invoiceTotal }
}

export function withCalculatedAccountingTotals(data: AccountingInvoiceFormData): AccountingInvoiceFormData {
  const totals = calculateAccountingTotals(data)
  return {
    ...data,
    totalBase: textMoney(totals.totalBase),
    totalVat: textMoney(totals.totalVat),
    invoiceTotal: textMoney(totals.invoiceTotal),
  }
}

function textMoney(value: unknown) {
  return toN(value).toFixed(2)
}

export function emptyAccountingInvoice(): AccountingInvoiceFormData {
  return {
    date: "",
    invoiceNumber: "",
    supplierOrCreditor: "",
    taxId: "",
    concept: "",
    exemptBase: "0.00",
    base21: "0.00",
    vat21: "0.00",
    base10: "0.00",
    vat10: "0.00",
    base4: "0.00",
    vat4: "0.00",
    base2: "0.00",
    vat2: "0.00",
    otherVatTaxes: [],
    totalBase: "0.00",
    totalVat: "0.00",
    withholdingTax: "0.00",
    invoiceTotal: "0.00",
    paymentMethod: "",
    ocrText: "",
    source: "MANUAL",
    entity: PaymentEntity.BAKERY,
    documentType: PaymentDocumentType.EXPENSE,
  }
}

export function invoiceDraftToAccounting(draft: InvoiceDraft, ocrText: string): AccountingInvoiceFormData {
  const form = emptyAccountingInvoice()
  const otherVatTaxes: AccountingVatTax<string>[] = []
  const taxes = {
    exemptBase: 0,
    base21: 0,
    vat21: 0,
    base10: 0,
    vat10: 0,
    base4: 0,
    vat4: 0,
    base2: 0,
    vat2: 0,
    withholdingTax: 0,
  }

  for (const tax of draft.taxes) {
    const percentage = Math.round(toN(tax.percentage) * 100) / 100
    const base = toN(tax.taxableBase)
    const quota = toN(tax.taxAmount)
    if (tax.type === "IRPF") {
      taxes.withholdingTax += quota
    } else if (tax.type === "IVA") {
      if (percentage === 21) { taxes.base21 += base; taxes.vat21 += quota }
      else if (percentage === 10) { taxes.base10 += base; taxes.vat10 += quota }
      else if (percentage === 4) { taxes.base4 += base; taxes.vat4 += quota }
      else if (percentage === 2) { taxes.base2 += base; taxes.vat2 += quota }
      else if (percentage === 0) taxes.exemptBase += base
      else if (percentage > 0 && percentage <= 100 && (base > 0 || quota > 0)) {
        otherVatTaxes.push({
          percentage: String(percentage),
          taxableBase: textMoney(base),
          taxAmount: textMoney(quota || calculateVat(base, percentage)),
        })
      }
    }
  }

  const calculatedTotals = calculateAccountingTotals({ ...taxes, otherVatTaxes })
  const totalBase = toN(draft.netTotal) || calculatedTotals.totalBase
  const totalVat = toN(draft.totalVat) || calculatedTotals.totalVat
  const withholdingTax = toN(draft.withholdingTotal) || taxes.withholdingTax
  const invoiceTotal = toN(draft.totalAmount)
  const hasTaxRows = draft.taxes.length > 0
  const needsVatRate = !hasTaxRows && totalBase > 0 && (totalVat > 0 || invoiceTotal - totalBase + withholdingTax > 0.02)
  if (needsVatRate) {
    otherVatTaxes.push({ percentage: "", taxableBase: textMoney(totalBase), taxAmount: textMoney(totalVat) })
  }
  const exemptBase = taxes.exemptBase || (!hasTaxRows && !needsVatRate ? totalBase : 0)

  return {
    ...form,
    date: draft.issueDate,
    invoiceNumber: [draft.series, draft.number].filter(Boolean).join("/"),
    supplierOrCreditor: draft.issuerLegalName.trim(),
    taxId: draft.issuerTaxId,
    concept: draft.lines.some((line) => line.description.trim()) ? "COMPRA" : "GASTO",
    exemptBase: textMoney(exemptBase),
    base21: textMoney(taxes.base21),
    vat21: textMoney(taxes.vat21),
    base10: textMoney(taxes.base10),
    vat10: textMoney(taxes.vat10),
    base4: textMoney(taxes.base4),
    vat4: textMoney(taxes.vat4),
    base2: textMoney(taxes.base2),
    vat2: textMoney(taxes.vat2),
    otherVatTaxes,
    totalBase: textMoney(totalBase),
    totalVat: textMoney(totalVat),
    withholdingTax: textMoney(withholdingTax),
    invoiceTotal: invoiceTotal > 0 ? textMoney(invoiceTotal) : "",
    paymentMethod: draft.paymentMethod,
    ocrText,
    source: "OCR",
    entity: form.entity,
    documentType: draft.lines.some((line) => line.description.trim()) ? PaymentDocumentType.MERCHANDISE_PURCHASE : PaymentDocumentType.EXPENSE,
  }
}

export function normalizeAccountingTaxId(value: string) {
  return normalizeTaxId(value)
}

export function normalizeAccountingInvoiceNumber(value: string) {
  return value.trim().toUpperCase()
}

export function normalizeAccountingInvoiceReference(value: string) {
  return normalizeAccountingInvoiceNumber(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]/gi, "")
}

export function comparableAccountingInvoiceNumber(series: string, number: string) {
  return normalizeAccountingInvoiceReference([series, number].filter(Boolean).join("/"))
}

export function accountingDbData(input: AccountingInvoiceInput, createdById: string, alerts: string[]) {
  const totals = calculateAccountingTotals(input)
  return {
    date: new Date(`${input.date}T00:00:00.000Z`),
    invoiceNumber: normalizeAccountingInvoiceNumber(input.invoiceNumber),
    supplierOrCreditor: input.supplierOrCreditor,
    taxId: normalizeAccountingTaxId(input.taxId),
    concept: input.concept,
    exemptBase: input.exemptBase,
    base21: input.base21,
    vat21: input.vat21,
    base10: input.base10,
    vat10: input.vat10,
    base4: input.base4,
    vat4: input.vat4,
    base2: input.base2,
    vat2: input.vat2,
    otherVatTaxes: input.otherVatTaxes,
    totalBase: totals.totalBase,
    totalVat: totals.totalVat,
    withholdingTax: input.withholdingTax,
    invoiceTotal: totals.invoiceTotal,
    paymentMethod: input.paymentMethod,
    ocrText: input.ocrText || null,
    source: input.source,
    entity: input.entity,
    documentType: input.documentType,
    reconciliationStatus: input.documentType === PaymentDocumentType.EXPENSE ? AccountingReconciliationStatus.NOT_APPLICABLE : AccountingReconciliationStatus.UNLINKED,
    alerts: alerts.length ? alerts : undefined,
    createdById,
  }
}

export function buildAccountingAmountWarnings(input: Pick<AccountingInvoiceInput, "exemptBase" | "base21" | "base10" | "base4" | "base2" | "totalBase" | "totalVat" | "withholdingTax" | "invoiceTotal">) {
  const hasBreakdown = input.totalBase > 0 || input.totalVat > 0 || input.withholdingTax > 0
  if (!hasBreakdown) return []

  const expected = input.totalBase + input.totalVat - input.withholdingTax
  if (Math.abs(expected - input.invoiceTotal) <= 0.02) return []
  return [`Importes no cuadran: base ${input.totalBase.toFixed(2)} + IVA ${input.totalVat.toFixed(2)} - IRPF ${input.withholdingTax.toFixed(2)} != total ${input.invoiceTotal.toFixed(2)}`]
}
