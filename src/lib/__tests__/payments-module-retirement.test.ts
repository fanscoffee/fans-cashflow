import { beforeEach, describe, expect, it, vi } from "vitest"

const databaseAccess = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, {
    get(_target, property) {
      databaseAccess(property)
      throw new Error("No debe acceder a la base para registrar pagos retirados")
    },
  }),
}))

import { createPayment, createPaymentSchema } from "@/lib/payments"

describe("Retirada del registro de nuevos pagos", () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(["EXPENSE", "GASTO", "ADVANCE", "ANTICIPO", "INVOICE", "FACTURA"])(
    "rechaza %s también desde el servicio, sin consultar ni escribir en la base",
    async (destinationType) => {
      const input = createPaymentSchema.parse({
        entity: "OBRADOR", paymentDate: "2027-01-01", paymentMethodId: "method",
        fundsAccountId: "account", creditorId: "creditor",
        applications: [{ destinationType, destinationId: "document", appliedAmount: 10 }],
      })
      await expect(createPayment({ id: "admin", role: "ADMIN" }, input))
        .rejects.toMatchObject({ status: 410, code: "PAYMENTS_MODULE_REMOVED" })
      expect(databaseAccess).not.toHaveBeenCalled()
    },
  )

  it("no acepta un pago mixto ni autorizaciones de exceso como vía alternativa", async () => {
    const input = createPaymentSchema.parse({
      entity: "COFFEE_SHOP", paymentDate: "2027-01-01", paymentMethodId: "method",
      fundsAccountId: "account", creditorId: "creditor", excessAuthorizedById: "authorizer", excessReason: "Histórico",
      applications: [
        { destinationType: "EXPENSE", destinationId: "expense", appliedAmount: 10 },
        { destinationType: "ADVANCE", destinationId: "advance", appliedAmount: 5 },
      ],
    })
    const original = JSON.stringify(input)
    await expect(createPayment({ id: "partner", role: "PARTNER" }, input))
      .rejects.toMatchObject({ status: 410, code: "PAYMENTS_MODULE_REMOVED" })
    expect(JSON.stringify(input)).toBe(original)
    expect(databaseAccess).not.toHaveBeenCalled()
  })
})
