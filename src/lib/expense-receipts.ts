import { ExpenseReceiptType } from "@/lib/database-enums"

export function expenseReceiptLabel(receipt: string) {
  if (receipt === ExpenseReceiptType.NO_RECEIPT || receipt === "SIN_JUSTIFICANTE") return "Sin factura / justificante"
  if (receipt === ExpenseReceiptType.RECEIPT || receipt === "RECIBO") return "Recibo"
  if (receipt === ExpenseReceiptType.TICKET) return "Ticket"
  if (receipt === ExpenseReceiptType.CONTRACT || receipt === "CONTRATO") return "Contrato"
  if (receipt === ExpenseReceiptType.INTERNAL_VOUCHER || receipt === "VALE_INTERNO") return "Vale interno"
  if (receipt === ExpenseReceiptType.INVOICE || receipt === "FACTURA") return "Factura"
  return receipt
}
