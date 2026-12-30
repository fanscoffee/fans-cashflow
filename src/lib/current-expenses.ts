import { CurrentExpenseStatus, ExpenseReceiptType, parseCurrentExpenseStatus, type DatabaseCurrentExpenseStatus, type DatabaseExpenseReceiptType } from "@/lib/database-enums"

// Compatibilidad de gastos anteriores: no necesitan una aprobación pendiente.
// No usar esta lista para anticipos, que conservan su propio circuito.
export const registeredExpenseStatuses: DatabaseCurrentExpenseStatus[] = [
  CurrentExpenseStatus.REGISTERED,
  CurrentExpenseStatus.PENDING_AUTHORIZATION,
  CurrentExpenseStatus.AUTHORIZED,
]

export function isRegisteredExpenseStatus(status: string) {
  const normalized = parseCurrentExpenseStatus(status)
  return normalized !== undefined && registeredExpenseStatuses.includes(normalized)
}

export function currentExpenseStatusLabel(status: string) {
  if (isRegisteredExpenseStatus(status)) return "Registrado"
  const normalized = parseCurrentExpenseStatus(status)
  if (normalized === CurrentExpenseStatus.DRAFT) return "Borrador"
  if (normalized === CurrentExpenseStatus.REJECTED) return "Rechazado (histórico)"
  if (normalized === CurrentExpenseStatus.PAID) return "Pagado"
  if (normalized === CurrentExpenseStatus.CLOSED) return "Cerrado"
  if (normalized === CurrentExpenseStatus.VOID) return "Anulado"
  return status
}

export function isEditableExpenseStatus(status: string) {
  const normalized = parseCurrentExpenseStatus(status)
  return normalized === CurrentExpenseStatus.DRAFT ||
    isRegisteredExpenseStatus(status) ||
    normalized === CurrentExpenseStatus.REJECTED
}

export function expenseRequiresCreditor(categoryCode: string, receipt: DatabaseExpenseReceiptType) {
  return categoryCode !== "PER" && !(categoryCode === "MEN" && receipt === ExpenseReceiptType.NO_RECEIPT)
}
