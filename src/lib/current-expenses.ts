import { CurrentExpenseStatus, ExpenseReceiptType, parseCurrentExpenseStatus, type DatabaseExpenseReceiptType } from "@/lib/database-enums"

export function isEditableExpenseStatus(status: string) {
  const normalized = parseCurrentExpenseStatus(status)
  return normalized === CurrentExpenseStatus.DRAFT ||
    normalized === CurrentExpenseStatus.PENDING_AUTHORIZATION ||
    normalized === CurrentExpenseStatus.AUTHORIZED ||
    normalized === CurrentExpenseStatus.REJECTED
}

export function expenseRequiresCreditor(categoryCode: string, receipt: DatabaseExpenseReceiptType) {
  return categoryCode !== "PER" && !(categoryCode === "MEN" && receipt === ExpenseReceiptType.NO_RECEIPT)
}
