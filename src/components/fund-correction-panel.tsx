"use client"

import { useState } from "react"
import { fundAmountSchema, type FundAdditionRecord, type FundCorrectionPreview } from "@/lib/fund-corrections"
import { toFixed, toN } from "@/lib/money"

export default function FundCorrectionPanel({ addition, onCancel, onSaved }: {
  addition: FundAdditionRecord
  onCancel: () => void
  onSaved: (result: FundCorrectionPreview) => void
}) {
  const [amount, setAmount] = useState(String(toN(addition.amount)))
  const [reason, setReason] = useState("")
  const [preview, setPreview] = useState<FundCorrectionPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [needsReview, setNeedsReview] = useState(false)

  async function review() {
    if (busy) return
    const parsed = fundAmountSchema.safeParse(Number(amount))
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    if (reason.trim().length < 3 || reason.trim().length > 500) { setError("Indica un motivo de entre 3 y 500 caracteres"); return }
    setBusy(true); setError(""); setPreview(null)
    try {
      const response = await fetch(`/api/fund-additions/${encodeURIComponent(addition.id)}?amount=${parsed.data}`, { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo revisar la corrección")
      setPreview(result); setNeedsReview(false)
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo revisar la corrección") }
    finally { setBusy(false) }
  }

  async function confirm() {
    if (!preview || busy) return
    setBusy(true); setError("")
    try {
      const response = await fetch(`/api/fund-additions/${encodeURIComponent(addition.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: preview.amount, reason: reason.trim(), expectedRevision: preview.revision,
          expectedAmount: preview.previousAmount, expectedImpact: { openShiftId: preview.openShift?.id ?? null, fund: preview.fund },
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        setPreview(null); setNeedsReview(true)
        throw new Error(result.error || "No se pudo guardar la corrección")
      }
      onSaved(result)
    } catch (error) {
      setPreview(null); setNeedsReview(true)
      setError(error instanceof Error ? error.message : "No se pudo conectar. Revisa de nuevo el importe antes de repetir: la corrección podría haberse guardado.")
    } finally { setBusy(false) }
  }

  return <section className="ui-panel space-y-3 border-2 border-blue-400" aria-label="Corregir aportación">
    <h2 className="text-lg font-semibold">Corregir aportación</h2>
    <p className="text-sm">{addition.description || "Aportación al fondo"} · {addition.createdBy.name || addition.createdBy.email} · {new Date(addition.createdAt).toLocaleString("es-ES")}</p>
    <p className="text-sm">Importe mostrado: <strong>{toFixed(addition.amount)} €</strong>. El depósito original y todas sus correcciones se conservan.</p>
    {error && <p role="alert" className="ui-notice ui-notice-error">{error}</p>}
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void review() }}>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Importe correcto<input required type="number" min="0.01" max="99999999.99" step="0.01" value={amount}
          onChange={(event) => { setAmount(event.target.value); setPreview(null) }} /></label>
        <label className="min-w-0 flex-1 text-sm">Motivo de la corrección<textarea required minLength={3} maxLength={500} value={reason}
          onChange={(event) => { setReason(event.target.value); setPreview(null) }} /></label>
        <button className="ui-button" type="submit">{busy ? "Procesando..." : needsReview ? "Revisar de nuevo" : "Revisar corrección"}</button>
      </fieldset>
    </form>
    {preview && <div className="space-y-2 rounded-md bg-blue-50 p-3" aria-label="Impacto de la corrección">
      <p>Importe actual: <strong>{toFixed(preview.previousAmount)} €</strong> → Importe correcto: <strong>{toFixed(preview.amount)} €</strong></p>
      <p>Diferencia: <strong>{preview.difference > 0 ? "+" : ""}{toFixed(preview.difference)} €</strong></p>
      <p>Fondo actual: {toFixed(preview.fund)} € → Fondo tras corregir: <strong>{toFixed(preview.resultingFund)} €</strong></p>
      <p className="text-sm">{preview.openShift
        ? `Se ajustarán apertura y saldo del turno abierto (${preview.openShift.date} · ${preview.openShift.shift}).`
        : "No hay turno abierto. La rectificación ya contará en el fondo disponible y se incorporará una sola vez en la siguiente apertura o reapertura autorizada."}</p>
      <p className="text-sm">No se modifica el dinero físico, ni se registra un gasto o retirada. Los cierres anteriores, ventas y gastos permanecen intactos.</p>
      {preview.resultingFund < 0 && <p className="text-sm font-semibold text-amber-900">El fondo quedará negativo. Revisa el efectivo real y los registros antes de confirmar.</p>}
      <button type="button" className="ui-button ui-button-primary" disabled={busy} onClick={() => void confirm()}>Confirmar corrección</button>
    </div>}
    <button type="button" className="ui-button" disabled={busy} onClick={onCancel}>Cancelar corrección</button>
  </section>
}
