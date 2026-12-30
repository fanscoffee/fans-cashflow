import { describe, expect, it } from "vitest"
import { currentExpenseStatusLabel, isEditableExpenseStatus, isRegisteredExpenseStatus } from "../current-expenses"
import { parseCurrentExpenseStatus } from "../database-enums"

describe("current expenses without approval", () => {
  it.each(["REGISTERED", "REGISTRADO", "PENDING_AUTHORIZATION", "PENDIENTE_AUTORIZACION", "AUTHORIZED", "AUTORIZADO"])("treats %s as registered and editable, without requiring approval", (status) => {
    expect(isRegisteredExpenseStatus(status)).toBe(true)
    expect(isEditableExpenseStatus(status)).toBe(true)
    expect(currentExpenseStatusLabel(status)).toBe("Registrado")
  })

  it.each(["DRAFT", "BORRADOR", "REJECTED", "RECHAZADO", "PAID", "PAGADO", "CLOSED", "CERRADO", "VOID", "ANULADO", "UNKNOWN"])("does not silently reactivate the %s state", (status) => {
    expect(isRegisteredExpenseStatus(status)).toBe(false)
  })

  it("keeps historical rejection explicit and the new stored enum compatible", () => {
    expect(currentExpenseStatusLabel("REJECTED")).toBe("Rechazado (histórico)")
    expect(parseCurrentExpenseStatus("REGISTRADO")).toBe("REGISTERED")
    expect(parseCurrentExpenseStatus("PENDIENTE_AUTORIZACION")).toBe("PENDING_AUTHORIZATION")
  })
})
