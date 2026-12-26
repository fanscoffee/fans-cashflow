"use client"

import { useEffect, useRef, useState } from "react"
import { extractDocument } from "@/lib/document-ocr"
import { parseInvoiceText } from "@/lib/invoice-ocr"
import {
  buildAccountingAmountWarnings,
  calculateVat,
  emptyAccountingInvoice,
  invoiceDraftToAccounting,
  normalizeAccountingInvoiceReference,
  normalizeAccountingTaxId,
  withCalculatedAccountingTotals,
  type AccountingInvoiceFormData,
  type AccountingVatTax,
  type AccountingDuplicateWarning,
} from "@/lib/accounting-invoices"
import { PaymentDocumentType, PaymentEntity, type DatabasePaymentEntity } from "@/lib/database-enums"

function numberValue(value: string) {
  const parsed = Number(value.replace(",", "."))
  return Number.isFinite(parsed) ? parsed : 0
}

function Input({ id, label, value, onChange, type = "text", required = false, error = false, readOnly = false, min = 0, max }: { id?: string; label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; error?: boolean; readOnly?: boolean; min?: number; max?: number }) {
  return (
    <label className="block text-xs text-gray-600">
      <span className="mb-1 block font-medium">{label}{required ? " *" : ""}</span>
      <input id={id} type={type} min={type === "number" ? min : undefined} max={max} step={type === "number" ? "0.01" : undefined}
        value={value} onChange={(event) => onChange(event.target.value)} readOnly={readOnly} className="w-full"
        aria-invalid={error || undefined} aria-readonly={readOnly || undefined} />
    </label>
  )
}

interface SupplierOption {
  id: string
  legalName: string
  taxId: string
}

const TAX_FIELDS = [
  { rate: "21", base: "base21", vat: "vat21" },
  { rate: "10", base: "base10", vat: "vat10" },
  { rate: "4", base: "base4", vat: "vat4" },
  { rate: "2", base: "base2", vat: "vat2" },
] as const

export default function AccountingInvoiceForm({ initialValues, onCancel, onSubmit, saving, duplicateWarning }: { initialValues?: AccountingInvoiceFormData; onCancel: () => void; onSubmit: (data: AccountingInvoiceFormData, confirmedDuplicateIds?: string[]) => Promise<boolean>; saving: boolean; duplicateWarning?: AccountingDuplicateWarning }) {
  const [data, setData] = useState<AccountingInvoiceFormData>(() => withCalculatedAccountingTotals(initialValues || emptyAccountingInvoice()))
  const [ocrStatus, setOcrStatus] = useState("")
  const [ocrError, setOcrError] = useState("")
  const [documentRead, setDocumentRead] = useState(initialValues?.source === "OCR")
  const [submitted, setSubmitted] = useState(false)
  const [ocrCopied, setOcrCopied] = useState(false)
  const [supplierOptions, setSupplierOptions] = useState<SupplierOption[]>([])
  const [supplierSearch, setSupplierSearch] = useState("")
  const [supplierMenuOpen, setSupplierMenuOpen] = useState(false)
  const [supplierLoading, setSupplierLoading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const duplicateNoticeRef = useRef<HTMLDivElement>(null)
  const activeDuplicateWarning = duplicateWarning?.formSnapshot === JSON.stringify(data) ? duplicateWarning : undefined

  useEffect(() => {
    if (duplicateWarning) duplicateNoticeRef.current?.focus()
  }, [duplicateWarning])

  function update<K extends keyof AccountingInvoiceFormData>(field: K, value: AccountingInvoiceFormData[K]) {
    setData((current) => withCalculatedAccountingTotals({ ...current, [field]: value }))
  }

  function updateTaxBase(tax: (typeof TAX_FIELDS)[number], value: string) {
    setData((current) => {
      const next = { ...current, [tax.base]: value }
      if (current.source === "MANUAL") next[tax.vat] = calculateVat(value, Number(tax.rate)).toFixed(2)
      return withCalculatedAccountingTotals(next)
    })
  }

  function updateOtherVatTax(index: number, field: keyof AccountingVatTax<string>, value: string) {
    setData((current) => {
      const otherVatTaxes = current.otherVatTaxes.map((tax, taxIndex) => {
        if (taxIndex !== index) return tax
        const next = { ...tax, [field]: value }
        if (field !== "taxAmount") {
          next.taxAmount = calculateVat(next.taxableBase, numberValue(next.percentage)).toFixed(2)
        }
        return next
      })
      return withCalculatedAccountingTotals({ ...current, otherVatTaxes })
    })
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const next = initialValues || emptyAccountingInvoice()
    setData(withCalculatedAccountingTotals(next))
    setDocumentRead(next.source === "OCR")
    setSubmitted(false)
  }, [initialValues])
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const query = supplierSearch.trim()
    if (!query) {
      setSupplierOptions([])
      setSupplierLoading(false)
      return
    }

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setSupplierLoading(true)
      try {
        const params = new URLSearchParams({ search: query })
        const response = await fetch(`/api/gestoria/proveedores?${params.toString()}`, { signal: controller.signal })
        if (!response.ok) throw new Error("No se pudieron cargar los proveedores")
        const result = await response.json() as { suppliers?: SupplierOption[] }
        setSupplierOptions(result.suppliers || [])
        setSupplierMenuOpen(true)
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return
        setSupplierOptions([])
      } finally {
        if (!controller.signal.aborted) setSupplierLoading(false)
      }
    }, 200)

    return () => {
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [supplierSearch])
  /* eslint-enable react-hooks/set-state-in-effect */

  function selectSupplier(supplier: SupplierOption) {
    update("supplierOrCreditor", supplier.legalName)
    update("taxId", supplier.taxId.toUpperCase())
    setSupplierSearch("")
    setSupplierOptions([])
    setSupplierMenuOpen(false)
  }

  async function handleFile(file: File) {
    setOcrError("")
    setOcrStatus("Procesando documento...")
    try {
      const text = await extractDocument(file, setOcrStatus, "spa+eng")
      if (!text.trim()) throw new Error("El documento no contiene texto legible")
      const draft = parseInvoiceText(text, { includeOtherVatRates: true })
      setData(withCalculatedAccountingTotals(invoiceDraftToAccounting(draft, text)))
      setDocumentRead(true)
      setOcrStatus("Documento leído. Revisa los datos antes de guardar.")
    } catch {
      setOcrError("No se pudo leer el documento. Completa o corrige los datos manualmente.")
      setOcrStatus("")
    }
  }

  async function copyOcrText() {
    if (!data.ocrText) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(data.ocrText)
      } else {
        const textarea = document.createElement("textarea")
        textarea.value = data.ocrText
        textarea.style.position = "fixed"
        textarea.style.opacity = "0"
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        const copied = document.execCommand("copy")
        textarea.remove()
        if (!copied) throw new Error("No se pudo copiar")
      }
      setOcrCopied(true)
      window.setTimeout(() => setOcrCopied(false), 2000)
    } catch {
      setOcrError("No se pudo copiar el texto OCR")
    }
  }

  const missingDate = !data.date
  const missingTotal = data.invoiceTotal.trim() === ""
  const missingOtherVat = data.otherVatTaxes.some((tax) => !tax.percentage || !tax.taxableBase)
  const missing = [
    missingDate ? "Fecha" : "",
    missingTotal ? "Total factura" : "",
    missingOtherVat ? "Porcentaje y base de otros tipos de IVA" : "",
  ].filter(Boolean)
  const warnings = buildAccountingAmountWarnings({
    exemptBase: numberValue(data.exemptBase),
    base21: numberValue(data.base21),
    base10: numberValue(data.base10),
    base4: numberValue(data.base4),
    base2: numberValue(data.base2),
    totalBase: numberValue(data.totalBase),
    totalVat: numberValue(data.totalVat),
    withholdingTax: numberValue(data.withholdingTax),
    invoiceTotal: numberValue(data.invoiceTotal),
  })

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSubmitted(true)
    if (missing.length > 0) return
    await onSubmit(data)
  }

  async function confirmDuplicate() {
    if (saving || !activeDuplicateWarning) return
    setSubmitted(true)
    if (missing.length > 0) return
    await onSubmit(data, activeDuplicateWarning.duplicates.map((duplicate) => duplicate.id))
  }

  return <form onSubmit={submit} className="space-y-5">
    <div className="ui-notice ui-notice-info">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => fileInputRef.current?.click()} className="ui-button ui-button-small">Leer PDF / imagen</button>
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf,image/*" className="hidden" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void handleFile(file) }} />
        {documentRead && <span className="text-xs text-green-800">Documento leído</span>}
      </div>
      <p className="mt-1 text-xs text-blue-800">OCR local. No se conserva el archivo original. Se guardan datos y texto reconocido.</p>
      {ocrStatus && <p className="mt-1 text-xs text-blue-800">{ocrStatus}</p>}
      {ocrError && <p className="mt-1 text-xs text-red-700">{ocrError}</p>}
    </div>

    {submitted && missing.length > 0 && <div className="ui-notice ui-notice-error" role="alert">Faltan: {missing.join(", ")}</div>}
    {warnings.map((warning) => <div key={warning} className="ui-notice ui-notice-warning">{warning}</div>)}
    {activeDuplicateWarning && (
      <div ref={duplicateNoticeRef} tabIndex={-1} role="alert" className="ui-notice ui-notice-warning space-y-3">
        <h3 className="font-semibold">Esta factura puede estar duplicada</h3>
        <p>No se ha guardado. Ya hay capturas con el mismo NIF y número de factura. Comprueba si otro socio la ha registrado.</p>
        <ul className="space-y-2">
          {activeDuplicateWarning.duplicates.map((duplicate) => (
            <li key={duplicate.id} className="rounded-md border border-amber-300 p-3">
              <p className="font-semibold">{duplicate.invoiceNumber} — {duplicate.supplierOrCreditor || "Sin proveedor"}</p>
              <p>Fecha: {new Date(duplicate.date).toLocaleDateString("es-ES")} · Total: {Number(duplicate.invoiceTotal).toFixed(2)} €</p>
              <p>Registrada por {duplicate.createdBy?.name || duplicate.createdBy?.email || "Usuario no disponible"} el {new Date(duplicate.createdAt).toLocaleString("es-ES")}</p>
              <a href={`/gestoria?capturaId=${encodeURIComponent(duplicate.id)}`} target="_blank" rel="noopener noreferrer" className="font-medium underline">Revisar captura existente (nueva pestaña)</a>
            </li>
          ))}
        </ul>
        <p>Si es la misma factura, cancela el alta. Solo continúa si has comprobado que son documentos distintos.</p>
        <button type="button" onClick={() => void confirmDuplicate()} disabled={saving} className="ui-button">He revisado las coincidencias: guardar de todos modos</button>
      </div>
    )}

    <section>
      <h3 className="mb-2 text-sm font-semibold text-gray-900">Identificación</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input id="gestoria-fecha" label="Fecha" type="date" value={data.date} onChange={(value) => update("date", value)} required error={submitted && missingDate} />
        <Input label="Factura Nº" value={data.invoiceNumber} onChange={(value) => update("invoiceNumber", value)} />
        <div
          className="relative grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSupplierMenuOpen(false)
          }}
        >
          <label className="block text-xs text-gray-600"><span className="mb-1 block font-medium">Proveedor / acreedor (opcional)</span><input id="gestoria-proveedor" role="combobox" value={data.supplierOrCreditor} onChange={(event) => { update("supplierOrCreditor", event.target.value); setSupplierSearch(event.target.value); setSupplierMenuOpen(true) }} onFocus={() => { if (data.supplierOrCreditor) { setSupplierSearch(data.supplierOrCreditor); setSupplierMenuOpen(true) } }} aria-autocomplete="list" aria-controls="gestoria-proveedores-lista" aria-expanded={supplierMenuOpen} className="w-full" /></label>
          <label className="block text-xs text-gray-600"><span className="mb-1 block font-medium">NIF</span><input id="gestoria-nif" role="combobox" value={data.taxId} onChange={(event) => { const value = event.target.value.toUpperCase(); update("taxId", value); setSupplierSearch(value); setSupplierMenuOpen(true) }} onFocus={() => { if (data.taxId) { setSupplierSearch(data.taxId); setSupplierMenuOpen(true) } }} aria-autocomplete="list" aria-controls="gestoria-proveedores-lista" aria-expanded={supplierMenuOpen} className="w-full" /></label>
          {supplierMenuOpen && supplierSearch.trim() && (
            <div id="gestoria-proveedores-lista" role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg sm:col-span-2">
              {supplierLoading ? <p className="px-3 py-2 text-xs text-gray-500">Buscando proveedores...</p> : supplierOptions.length === 0 ? <p className="px-3 py-2 text-xs text-gray-500">No se encontraron proveedores.</p> : supplierOptions.map((supplier) => <button key={supplier.id} type="button" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => selectSupplier(supplier)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-blue-50"><span className="min-w-0 truncate font-medium text-gray-900">{supplier.legalName}</span><span className="shrink-0 font-mono text-xs text-gray-500">{supplier.taxId}</span></button>)}
            </div>
          )}
        </div>
        <Input label="Concepto" value={data.concept} onChange={(value) => update("concept", value)} />
        <Input label="Forma pago" value={data.paymentMethod} onChange={(value) => update("paymentMethod", value)} />
        <label className="block text-xs text-gray-600"><span className="mb-1 block font-medium">Entidad *</span><select aria-label="Entidad de la factura" value={data.entity} onChange={(event) => update("entity", event.target.value as DatabasePaymentEntity)} className="w-full"><option value={PaymentEntity.BAKERY}>Obrador</option><option value={PaymentEntity.COFFEE_SHOP}>Cafetería</option></select></label>
        <label className="block text-xs text-gray-600"><span className="mb-1 block font-medium">Tipo de documento</span><select value={data.documentType} onChange={(event) => update("documentType", event.target.value as typeof data.documentType)} className="w-full"><option value={PaymentDocumentType.MERCHANDISE_PURCHASE}>Compra de mercancía</option><option value={PaymentDocumentType.EXPENSE}>Gasto / servicio</option></select><span className="mt-1 block text-xs text-gray-500">Solo las compras de mercancía permiten buscar albaranes.</span></label>
      </div>
      {(!normalizeAccountingTaxId(data.taxId) || !normalizeAccountingInvoiceReference(data.invoiceNumber)) && (
        <p className="mt-2 text-xs text-amber-800">Indica el NIF y el número de factura para poder detectar capturas duplicadas al guardar.</p>
      )}
    </section>

    <section>
      <h3 className="mb-2 text-sm font-semibold text-gray-900">Impuestos</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Base exenta / 0%" type="number" value={data.exemptBase} onChange={(value) => update("exemptBase", value)} />
        {TAX_FIELDS.map((tax) => <div key={tax.rate} className="grid grid-cols-2 gap-2 rounded-md border border-gray-200 p-2"><Input label={`Base ${tax.rate}%`} type="number" value={data[tax.base]} onChange={(value) => updateTaxBase(tax, value)} /><Input label={`IVA ${tax.rate}%`} type="number" value={data[tax.vat]} onChange={(value) => update(tax.vat, value)} readOnly={data.source === "MANUAL"} /></div>)}
      </div>
      <div className="mt-3 space-y-2">
        {data.otherVatTaxes.map((tax, index) => (
          <div key={index} className="grid grid-cols-1 gap-2 rounded-md border border-gray-200 p-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Input label="Otro IVA (%)" type="number" min={0.01} max={100} value={tax.percentage} onChange={(value) => updateOtherVatTax(index, "percentage", value)} error={submitted && !tax.percentage} />
            <Input label="Base imponible (€)" type="number" value={tax.taxableBase} onChange={(value) => updateOtherVatTax(index, "taxableBase", value)} error={submitted && !tax.taxableBase} />
            <Input label="Cuota IVA (€)" type="number" value={tax.taxAmount} onChange={(value) => updateOtherVatTax(index, "taxAmount", value)} readOnly={data.source === "MANUAL"} />
            <button type="button" className="ui-button ui-button-small ui-button-subtle self-end text-red-700 hover:bg-red-50 hover:text-red-800" aria-label={`Quitar otro IVA ${index + 1}`} onClick={() => update("otherVatTaxes", data.otherVatTaxes.filter((_, taxIndex) => taxIndex !== index))}>
              Quitar
            </button>
          </div>
        ))}
        <button type="button" className="ui-button ui-button-small" onClick={() => update("otherVatTaxes", [...data.otherVatTaxes, { percentage: "", taxableBase: "", taxAmount: "0.00" }])}>
          + Añadir otro IVA
        </button>
      </div>
    </section>

    <section>
      <h3 className="mb-2 text-sm font-semibold text-gray-900">Totales</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Input label="Total base imponible" type="number" value={data.totalBase} onChange={(value) => update("totalBase", value)} readOnly />
        <Input label="Total cuota IVA" type="number" value={data.totalVat} onChange={(value) => update("totalVat", value)} readOnly />
        <Input label="IRPF" type="number" value={data.withholdingTax} onChange={(value) => update("withholdingTax", value)} />
        <Input id="gestoria-total" label="Total factura" type="number" value={data.invoiceTotal} onChange={(value) => update("invoiceTotal", value)} required error={submitted && missingTotal} readOnly />
      </div>
    </section>

    {data.ocrText && <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer text-sm font-medium text-gray-800">Texto OCR guardado</summary><div className="mt-2 flex flex-wrap items-center gap-2"><button type="button" onClick={() => void copyOcrText()} className="ui-button ui-button-small">{ocrCopied ? "Copiado" : "Copiar texto"}</button></div><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-gray-600">{data.ocrText}</pre></details>}

    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
      <button type="button" onClick={onCancel} className="ui-button">Cancelar</button>
      <button type="submit" disabled={saving} className="ui-button ui-button-primary">{saving ? "Guardando..." : "Guardar factura"}</button>
    </div>
  </form>
}
