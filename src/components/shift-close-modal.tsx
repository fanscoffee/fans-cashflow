"use client"

import { useMemo, useRef, useState } from "react"
import { PSM } from "tesseract.js"
import type { ShiftClose, Shift } from "@/types/shift"
import { toN } from "@/lib/money"
import { createLocalOcrWorker } from "@/lib/document-ocr"
import {
  createLowerTicketCrop,
  createTaxTicketCrop,
  extractShiftTicket,
  mergeShiftTicketReadings,
  SHIFT_TICKET_NUMERIC_FIELDS,
  type ShiftTicketFields,
} from "@/lib/shift-close-ticket"

export interface ShiftCloseFormData extends ShiftTicketFields {
  varianceNote: string
  cash: string
  caixaBankAmount: string
  santanderAmount: string
  noInformation?: boolean
  productionReviewed: boolean
  wasteReviewed: boolean
}

const EMPTY_FIELDS: ShiftCloseFormData = {
  cashCloseNumber: "",
  openingDateTime: "",
  closingDateTime: "",
  grossSales: "",
  refunds: "",
  discounts: "",
  netSales: "",
  cashSales: "",
  cardSales: "",
  breadVat4Base: "",
  breadVat4Amount: "",
  vat10Base: "",
  vat10Amount: "",
  varianceNote: "",
  cash: "",
  caixaBankAmount: "",
  santanderAmount: "",
  productionReviewed: false,
  wasteReviewed: false,
}

function localDateTime(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  required = true,
  allowNegative = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: "text" | "number" | "datetime-local"
  required?: boolean
  allowNegative?: boolean
}) {
  return (
    <label className="block text-xs text-gray-600">
      <span className="mb-1 block font-medium">{label}{required ? " *" : ""}</span>
      <input
        type={type}
        step={type === "number" ? "0.01" : undefined}
        min={type === "number" && !allowNegative ? "0" : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full"
      />
    </label>
  )
}

export default function ShiftCloseModal({
  shift,
  initialClose,
  requirePhoto = true,
  onCancel,
  onSubmit,
  submitError,
  saving,
}: {
  shift: Shift
  initialClose?: ShiftClose | null
  requirePhoto?: boolean
  onCancel: () => void
  onSubmit: (data: ShiftCloseFormData) => Promise<void | boolean | string>
  submitError?: string
  saving: boolean
}) {
  const [fields, setFields] = useState<ShiftCloseFormData>(() => {
    if (!initialClose) {
      return {
        ...EMPTY_FIELDS,
        cash: String(toN(shift.cash)),
        caixaBankAmount: String(toN(shift.caixaBankAmount)),
        santanderAmount: String(toN(shift.santanderAmount)),
        productionReviewed: Boolean(shift.operationalReview?.productionReviewed),
        wasteReviewed: Boolean(shift.operationalReview?.wasteReviewed),
      }
    }

    const values = initialClose as unknown as Record<string, string | number | null>
    const initial = { ...EMPTY_FIELDS } as Omit<ShiftCloseFormData, "noInformation">
    for (const key of Object.keys(initial) as (keyof typeof initial)[]) {
      if (key === "productionReviewed" || key === "wasteReviewed") continue
      if (key in values && values[key] != null) {
        ;(initial as unknown as Record<string, string | boolean>)[key] = String(values[key])
      }
    }
    initial.openingDateTime = localDateTime(initialClose.openingDateTime)
    initial.closingDateTime = localDateTime(initialClose.closingDateTime)
    initial.cash = String(toN(shift.cash))
    initial.caixaBankAmount = String(toN(shift.caixaBankAmount))
    initial.santanderAmount = String(toN(shift.santanderAmount))
    initial.productionReviewed = Boolean(shift.operationalReview?.productionReviewed)
    initial.wasteReviewed = Boolean(shift.operationalReview?.wasteReviewed)
    return initial
  })
  const [ocrStatus, setOcrStatus] = useState("")
  const [ocrError, setOcrError] = useState("")
  const [ocrCompleted, setOcrCompleted] = useState(false)
  const [fileName, setFileName] = useState("")
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const updateField = (field: keyof ShiftCloseFormData, value: string) => {
    setFields((previous) => ({ ...previous, [field]: value }))
  }

  async function handleImage(file: File) {
    setFileName(file.name)
    setOcrError("")
    setOcrCompleted(false)
    setOcrStatus("Preparando lectura...")

    try {
      const worker = await createLocalOcrWorker("spa", setOcrStatus)
      try {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" })
        const fullResult = await worker.recognize(file)
        let lowerInput: File | HTMLCanvasElement = file
        let hasLowerCrop = false
        try {
          lowerInput = await createLowerTicketCrop(file)
          hasLowerCrop = true
        } catch {
          // OCR can still use the original image if this browser cannot create a crop.
        }
        if (!hasLowerCrop) {
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, preserve_interword_spaces: "1" })
        }
        const lowerResult = await worker.recognize(lowerInput)
        const generalReading = mergeShiftTicketReadings(
          extractShiftTicket(lowerResult.data.text),
          extractShiftTicket(fullResult.data.text),
        )
        let parsed = generalReading
        try {
          const taxInput = await createTaxTicketCrop(file)
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: "1" })
          const taxResult = await worker.recognize(taxInput)
          parsed = mergeShiftTicketReadings(extractShiftTicket(taxResult.data.text), generalReading)
        } catch {
          // Keep the two general OCR readings if the focused tax pass is unavailable.
        }
        setFields((previous) => ({
          ...previous,
          ...parsed,
        }))
      } finally {
        await worker.terminate()
      }
      setOcrCompleted(true)
      setOcrStatus("Lectura completada. Revisa todos los campos antes de confirmar.")
    } catch {
      setOcrError("No se pudo leer la imagen. Sube una foto más nítida o completa los campos manualmente.")
      setOcrStatus("")
    }
  }

  const missingFields = useMemo(() => {
    const missing: string[] = []
    for (const field of SHIFT_TICKET_NUMERIC_FIELDS) {
      if (fields[field].trim() === "") missing.push(field)
    }
    if (!fields.cashCloseNumber.trim()) missing.push("cashCloseNumber")
    if (!fields.openingDateTime.trim()) missing.push("openingDateTime")
    if (!fields.closingDateTime.trim()) missing.push("closingDateTime")
    if (fields.cash.trim() === "") missing.push("cash")
    if (fields.caixaBankAmount.trim() === "") missing.push("caixaBankAmount")
    if (fields.santanderAmount.trim() === "") missing.push("santanderAmount")
    return missing
  }, [fields])

  const cashDifference = toN(fields.cash) - toN(fields.cashSales)
  const tarjetaDifference = toN(fields.caixaBankAmount) + toN(fields.santanderAmount) - toN(fields.cardSales)
  const hasPaymentDifference = Math.abs(cashDifference) > 0.009 || Math.abs(tarjetaDifference) > 0.009
  const operationalReviewComplete = fields.productionReviewed && fields.wasteReviewed
  const canConfirm = (ocrCompleted || !requirePhoto) && missingFields.length === 0 && (!hasPaymentDifference || fields.varianceNote.trim().length > 0) && operationalReviewComplete

  async function handleSubmit() {
    if (!canConfirm) return
    await onSubmit(fields)
  }

  async function handleQuickClose() {
    if (!confirm("¿Cerrar el turno sin registrar información del ticket?")) return
    if (!operationalReviewComplete) return
    await onSubmit({ ...EMPTY_FIELDS, productionReviewed: true, wasteReviewed: true, noInformation: true })
  }

  return (
    <div className="ui-overlay overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="ui-dialog mx-auto max-w-5xl p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Cierre de turno</h2>
            <p className="text-sm text-gray-500">
              {new Date(shift.date).toLocaleDateString("es-ES")} — {shift.shift}
            </p>
          </div>
          <button type="button" onClick={onCancel} className="ui-button shrink-0">Cerrar</button>
        </div>

        {requirePhoto ? (
          <div className="ui-notice ui-notice-info mb-4">
            <p className="text-sm font-medium text-blue-900">Carga el ticket de cierre</p>
            <p className="mt-1 text-xs text-blue-800">La imagen se procesa en este dispositivo y no se conserva.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => cameraInputRef.current?.click()} className="ui-button ui-button-small">
                Tomar foto
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="ui-button ui-button-small">
                Seleccionar imagen
              </button>
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => event.target.files?.[0] && handleImage(event.target.files[0])} />
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => event.target.files?.[0] && handleImage(event.target.files[0])} />
            </div>
            {fileName && <p className="mt-2 break-words text-xs text-gray-600 [overflow-wrap:anywhere]">Imagen procesada: {fileName}</p>}
            {ocrStatus && <p className="mt-2 text-xs text-blue-800">{ocrStatus}</p>}
            {ocrError && <p className="mt-2 text-xs text-red-600">{ocrError}</p>}
          </div>
        ) : (
          <div className="ui-notice ui-notice-warning mb-4">
            Turno reabierto por un socio. Puedes corregir los datos confirmados sin volver a cargar la foto.
          </div>
        )}

        <div className="space-y-4">
          <section className="ui-notice ui-notice-info">
            <h3 className="text-sm font-semibold">Revisión operativa</h3>
            <p className="mt-1 text-xs">
              {shift._count?.productionEntries || 0} elaboraciones · {shift._count?.wasteEntries || 0} mermas registradas. Puedes confirmar aunque ambos valores sean cero.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={fields.productionReviewed} onChange={(event) => setFields((current) => ({ ...current, productionReviewed: event.target.checked }))} />
                Producción revisada
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={fields.wasteReviewed} onChange={(event) => setFields((current) => ({ ...current, wasteReviewed: event.target.checked }))} />
                Mermas revisadas
              </label>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Identificación</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputField label="Número de cierre" value={fields.cashCloseNumber} onChange={(value) => updateField("cashCloseNumber", value)} />
              <InputField label="Apertura ticket" type="datetime-local" value={fields.openingDateTime} onChange={(value) => updateField("openingDateTime", value)} />
              <InputField label="Cierre ticket" type="datetime-local" value={fields.closingDateTime} onChange={(value) => updateField("closingDateTime", value)} />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Resumen de ventas</h3>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-4">
              <InputField label="Ventas brutas" type="number" value={fields.grossSales} onChange={(value) => updateField("grossSales", value)} />
              <InputField label="Reembolsos" type="number" value={fields.refunds} onChange={(value) => updateField("refunds", value)} />
              <InputField label="Descuentos" type="number" value={fields.discounts} onChange={(value) => updateField("discounts", value)} />
              <InputField label="Ventas netas" type="number" value={fields.netSales} onChange={(value) => updateField("netSales", value)} />
              <InputField label="Efectivo ticket" type="number" value={fields.cashSales} onChange={(value) => updateField("cashSales", value)} />
              <InputField label="Por tarjeta ticket" type="number" value={fields.cardSales} onChange={(value) => updateField("cardSales", value)} />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Impuestos</h3>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-4">
              <InputField label="IVA Pan 4% — base" type="number" value={fields.breadVat4Base} onChange={(value) => updateField("breadVat4Base", value)} />
              <InputField label="IVA Pan 4% — cuota" type="number" value={fields.breadVat4Amount} onChange={(value) => updateField("breadVat4Amount", value)} />
              <InputField label="IVA 10% — base" type="number" value={fields.vat10Base} onChange={(value) => updateField("vat10Base", value)} />
              <InputField label="IVA 10% — cuota" type="number" value={fields.vat10Amount} onChange={(value) => updateField("vat10Amount", value)} />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Control de importes actuales</h3>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-4">
              <InputField label="Efectivo del turno" type="number" value={fields.cash} onChange={(value) => updateField("cash", value)} />
              <InputField label="Caixa" type="number" value={fields.caixaBankAmount} onChange={(value) => updateField("caixaBankAmount", value)} />
              <InputField label="Santander" type="number" value={fields.santanderAmount} onChange={(value) => updateField("santanderAmount", value)} />
            </div>
            {hasPaymentDifference && (
              <div className="ui-notice ui-notice-warning mt-3">
                <p className="font-medium">Hay un descuadre con el ticket.</p>
                <p>Efectivo: {cashDifference.toFixed(2)} € · Tarjeta: {tarjetaDifference.toFixed(2)} €</p>
                <label className="mt-2 block text-xs font-medium">
                  Observación obligatoria
                  <textarea value={fields.varianceNote} onChange={(event) => updateField("varianceNote", event.target.value)} className="mt-1 min-h-20 w-full" />
                </label>
              </div>
            )}
          </section>
        </div>

        {missingFields.length > 0 && ocrCompleted && (
          <p className="ui-notice ui-notice-error mt-4">Completa todos los campos pendientes antes de confirmar.</p>
        )}
        {!ocrCompleted && requirePhoto && <p className="ui-notice ui-notice-warning mt-4">La foto es obligatoria. Carga el ticket para rellenar los datos automáticamente.</p>}
        {submitError && <p role="alert" className="ui-notice ui-notice-error mt-4">{submitError}</p>}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} className="ui-button w-full sm:w-auto">Cancelar</button>
          <button type="button" onClick={handleQuickClose} disabled={saving || !operationalReviewComplete} className="ui-button w-full border-red-300 text-red-700 hover:bg-red-50 sm:w-auto">
            {saving ? "Cerrando..." : "Cerrar turno sin información"}
          </button>
          <button type="button" onClick={handleSubmit} disabled={!canConfirm || saving} className="ui-button ui-button-danger w-full sm:w-auto">
            {saving ? "Guardando..." : "Confirmar y cerrar turno"}
          </button>
        </div>
      </div>
    </div>
  )
}
