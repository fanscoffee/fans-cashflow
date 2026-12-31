"use client"

import { useRef, useState, type FormEvent } from "react"
import { parsePaymentEntity, type DatabaseInvoiceWorkflowStatus } from "@/lib/database-enums"

interface Attachment {
  id: string
  fileName: string
  mimeType: string
}

export interface InvoiceValidationResult {
  workflowStatus: DatabaseInvoiceWorkflowStatus
  confirmedAmount: string | number | null
  withheldAmount: string | number | null
  updatedAt: string
  confirmedAt: string
}

interface Props {
  invoice: {
    id: string
    series: string
    number: string
    entity?: string
    totalAmount: string | number
    withheldAmount?: string | number | null
    withholdingReason?: string | null
    updatedAt?: string
    attachments: Attachment[]
    permissions?: { canUploadAttachment: boolean }
  }
  onAttachmentUploaded: (attachment: Attachment) => void
  onValidated: (result: InvoiceValidationResult) => Promise<void>
  onBusyChange: (busy: boolean) => void
  onReload: () => Promise<void>
}

export default function InvoiceValidation({ invoice, onAttachmentUploaded, onValidated, onBusyChange, onReload }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [reviewed, setReviewed] = useState(false)
  const [reason, setReason] = useState(invoice.withholdingReason || "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [stale, setStale] = useState(false)
  const busy = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const hasAttachment = invoice.attachments.length > 0
  const entity = parsePaymentEntity(invoice.entity)
  const withheldAmount = Number(invoice.withheldAmount || 0)
  const confirmedAmount = Number((Number(invoice.totalAmount) - withheldAmount).toFixed(2))
  const reference = `${invoice.series ? `${invoice.series}/` : ""}${invoice.number}`

  async function uploadAttachment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy.current) return
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size <= 0 || file.size > 6 * 1024 * 1024) {
      setError("El adjunto debe ser PDF, JPG o PNG de hasta 6 MB")
      return
    }
    busy.current = true
    onBusyChange(true)
    setSaving(true); setError(""); setSuccess("")
    try {
      const body = new FormData()
      body.set("invoiceId", invoice.id)
      body.set("file", file)
      const response = await fetch("/api/pagos/adjuntos", { method: "POST", body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo guardar el adjunto")
      onAttachmentUploaded(result)
      setFile(null)
      if (fileInput.current) fileInput.current.value = ""
      setReviewed(false)
      setSuccess("Adjunto guardado. La factura todavía no está validada.")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar el adjunto")
    } finally {
      busy.current = false
      onBusyChange(false)
      setSaving(false)
    }
  }

  async function validateInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || stale || !reviewed || !hasAttachment || !entity || !invoice.updatedAt) return
    if (!window.confirm(`¿Validar la factura ${reference} por ${Number(invoice.totalAmount).toFixed(2)} €? Confirmas que has revisado los datos fiscales, los importes y los albaranes. No se registrará ningún pago.`)) return
    busy.current = true
    onBusyChange(true)
    setSaving(true); setError(""); setSuccess("")
    try {
      const response = await fetch(`/api/inventario/facturas/${invoice.id}/conformar`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity,
          confirmedAmount,
          withheldAmount,
          withholdingReason: withheldAmount > 0 ? reason.trim() : "",
          sourceReference: "Validación desde el detalle de factura",
          updatedAt: invoice.updatedAt,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.code === "INVOICE_CHANGED") { setStale(true); setReviewed(false) }
        throw new Error(result.error || "No se pudo validar la factura")
      }
      await onValidated(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo validar la factura")
    } finally {
      busy.current = false
      onBusyChange(false)
      setSaving(false)
    }
  }

  return (
    <section className="mt-4 space-y-3 rounded-md border border-blue-200 bg-blue-50 p-4" aria-labelledby="invoice-validation-title">
      <h3 id="invoice-validation-title" className="font-semibold text-blue-950">Validación documental</h3>
      <p className="text-sm text-blue-900">Revisa la factura, sus datos fiscales, importes y albaranes antes de validarla. No se modificarán los totales ni se registrará ningún pago.</p>
      {error && <p role="alert" className="ui-notice ui-notice-error">{error}</p>}
      {stale && <button type="button" disabled={saving} onClick={() => void onReload()} className="ui-button">Recargar factura</button>}
      {success && <p role="status" className="ui-notice ui-notice-success">{success}</p>}
      {hasAttachment ? (
        <p className="text-sm text-blue-900">Documento adjunto: {invoice.attachments.map((attachment) => attachment.fileName).join(", ")}</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-amber-900">Falta el documento adjunto obligatorio. Puedes añadirlo sin editar ni desvincular la factura.</p>
          {invoice.permissions?.canUploadAttachment ? (
            <form onSubmit={uploadAttachment} className="flex flex-wrap items-end gap-3">
              <label className="block min-w-0 text-sm text-blue-950">Adjuntar factura (PDF, JPG o PNG, hasta 6 MB)
                <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png" disabled={saving} onChange={(event) => { setFile(event.target.files?.[0] || null); setError("") }} className="mt-1 block w-full" />
              </label>
              <button type="submit" className="ui-button" disabled={saving || !file}>{saving ? "Guardando..." : "Guardar adjunto"}</button>
            </form>
          ) : <p className="text-sm text-amber-900">No tienes permiso para subir adjuntos. Solicítalo a una persona con permiso de registro.</p>}
        </div>
      )}
      {(!entity || !invoice.updatedAt) && <p role="alert" className="text-sm text-amber-900">Recarga la factura para obtener su entidad y versión actuales antes de validar.</p>}
      <form onSubmit={validateInvoice} className="space-y-3">
        <p className="text-sm text-blue-950">Importe a conformar: {confirmedAmount.toFixed(2)} €{withheldAmount > 0 ? ` · Importe retenido: ${withheldAmount.toFixed(2)} €` : ""}</p>
        {withheldAmount > 0 && <label className="block text-sm text-blue-950">Motivo de la retención
          <input value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={500} disabled={saving} className="mt-1 block w-full" />
        </label>}
        <label className="flex items-start gap-2 text-sm text-blue-950">
          <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} disabled={saving || stale} required className="mt-1" />
          He revisado los datos fiscales, los importes, los albaranes y las alertas de esta factura.
        </label>
        <button type="submit" className="ui-button ui-button-primary" disabled={saving || stale || !reviewed || !hasAttachment || !entity || !invoice.updatedAt || !Number.isFinite(confirmedAmount) || confirmedAmount <= 0 || (withheldAmount > 0 && !reason.trim())}>
          {saving ? "Procesando..." : "Validar factura"}
        </button>
      </form>
    </section>
  )
}
