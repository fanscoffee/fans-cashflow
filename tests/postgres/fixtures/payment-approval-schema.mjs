/**
 * Contrato anterior a la retirada, exclusivamente para ensayos sintéticos.
 * No reintroduce el modelo en la aplicación ni necesita un cliente legacy generado.
 * @param {string} schema
 */
export function withLegacyPaymentApproval(schema) {
  if (/\bPaymentApproval\b/.test(schema)) throw new Error("Se exige el esquema posterior a la retirada")
  const additions = [
    ["  fundsMovements               FundsMovement[]", '  paymentApprovals             PaymentApproval[]        @relation("ApprovalUser")\n'],
    ["  fundsMovement      FundsMovement?", "  approvals          PaymentApproval[]\n"],
    ["model FundsMovement {", `model PaymentApproval {
  id        String   @id @default(cuid())
  paymentId String
  userId    String
  type      String
  reason    String
  createdAt DateTime @default(now())

  payment Payment @relation(fields: [paymentId], references: [id], onDelete: Cascade)
  user    User    @relation("ApprovalUser", fields: [userId], references: [id])

  @@index([paymentId, type])
}

`],
  ]
  let legacy = schema
  for (const [anchor, addition] of additions) {
    if (legacy.split(anchor).length !== 2) throw new Error("Cambió el contrato del esquema: revisar fixture legacy")
    legacy = legacy.replace(anchor, () => addition + anchor)
  }
  return legacy
}
