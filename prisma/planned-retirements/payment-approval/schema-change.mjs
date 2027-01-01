/**
 * Genera un candidato en memoria. Nunca escribe el esquema principal ni activa SQL.
 * La promoción del candidato requiere cerrar las condiciones del README.
 * @param {string} schema
 */
export function withoutPaymentApproval(schema) {
  const removals = [
    /^  paymentApprovals[^\n]*PaymentApproval\[\][^\n]*\n/gm,
    /^  approvals[^\n]*PaymentApproval\[\][^\n]*\n/gm,
    /^model PaymentApproval \{[\s\S]*?^\}\n\n/gm,
  ]
  let candidate = schema
  for (const expression of removals) {
    if ([...candidate.matchAll(expression)].length !== 1) {
      throw new Error("El esquema cambió: revisar la retirada de PaymentApproval")
    }
    candidate = candidate.replace(expression, "")
  }
  if (/\bPaymentApproval\b/.test(candidate)) throw new Error("Quedan dependencias de PaymentApproval")
  return candidate
}
