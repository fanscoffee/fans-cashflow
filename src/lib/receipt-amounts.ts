import { calculateVatInclusiveAmount } from "@/lib/product-pricing"

type ReceiptLineAmountInput = {
  receivedQuantity: unknown
  unitPrice: unknown
  genericVatPercentage?: unknown
  product: { purchaseVatPercentage?: unknown; vatPercentage?: unknown } | null
}

export type ReceiptAmounts = {
  base: number
  vat: number
  transport: number
  total: number
}

function receiptLineVat(line: ReceiptLineAmountInput) {
  return line.product
    ? line.product.purchaseVatPercentage ?? line.product.vatPercentage
    : line.genericVatPercentage
}

export function unitPriceIncludingVat(line: ReceiptLineAmountInput) {
  return calculateVatInclusiveAmount({
    amount: line.unitPrice,
    vatPercentage: receiptLineVat(line),
  }) ?? Number(line.unitPrice)
}

export function lineVatPercentage(line: ReceiptLineAmountInput) {
  const percentage = Number(receiptLineVat(line))
  return Number.isFinite(percentage) ? percentage : 0
}

export function calculateReceiptAmounts(receipt: {
  lines: readonly ReceiptLineAmountInput[]
  transportCost: unknown
}): ReceiptAmounts & { productsWithVat: number } {
  let base = 0
  let productsWithVat = 0
  for (const line of receipt.lines) {
    const quantity = Number(line.receivedQuantity)
    base += quantity * Number(line.unitPrice)
    productsWithVat += quantity * unitPriceIncludingVat(line)
  }

  const transport = Number(receipt.transportCost || 0)
  return { base, vat: productsWithVat - base, transport, total: productsWithVat + transport, productsWithVat }
}

export function sumReceiptAmounts(amounts: readonly ReceiptAmounts[]): ReceiptAmounts {
  const totals = { base: 0, vat: 0, transport: 0, total: 0 }
  for (const receipt of amounts) {
    // Sum the cent amounts shown on each receipt.
    totals.base += Number(receipt.base.toFixed(2))
    totals.vat += Number(receipt.vat.toFixed(2))
    totals.transport += Number(receipt.transport.toFixed(2))
    totals.total += Number(receipt.total.toFixed(2))
  }
  return totals
}
