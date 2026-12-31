import { readOtherVatTaxes } from "@/lib/accounting-invoices"
import { AccountingInvoiceOrigin, PaymentDocumentType, PaymentEntity, parsePaymentDocumentType, parsePaymentEntity } from "@/lib/database-enums"

type Amount = number | string | null

export interface AccountingCaptureDetailsData {
  date?: string | null
  concept?: string | null
  source?: string | null
  entity?: string | null
  documentType?: string | null
  paymentMethod?: string | null
  createdAt?: string | null
  exemptBase?: Amount
  base21?: Amount
  vat21?: Amount
  base10?: Amount
  vat10?: Amount
  base4?: Amount
  vat4?: Amount
  base2?: Amount
  vat2?: Amount
  otherVatTaxes?: unknown
  totalBase?: Amount
  totalVat?: Amount
  withholdingTax?: Amount
  invoiceTotal?: Amount
}

function text(value: string | null | undefined, fallback = "No informado") {
  return value?.trim() || fallback
}

function money(value: Amount | undefined) {
  if (value == null || (typeof value === "string" && !value.trim())) return "No informado"
  const amount = Number(value)
  return Number.isFinite(amount) ? `${amount.toFixed(2)} €` : "No informado"
}

function date(value: string | null | undefined) {
  if (!value) return "No informada"
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleDateString("es-ES", { timeZone: "UTC" }) : "No informada"
}

function entityLabel(value: string | null | undefined) {
  const entity = parsePaymentEntity(value)
  if (entity === PaymentEntity.BAKERY) return "Obrador"
  if (entity === PaymentEntity.COFFEE_SHOP) return "Cafetería"
  return "No informada"
}

function typeLabel(value: string | null | undefined) {
  const type = parsePaymentDocumentType(value)
  if (type === PaymentDocumentType.MERCHANDISE_PURCHASE) return "Compra de mercancía"
  if (type === PaymentDocumentType.EXPENSE) return "Gasto / servicio"
  return "Pendiente de clasificar"
}

export default function AccountingCaptureDetails({ capture }: { capture: AccountingCaptureDetailsData }) {
  const taxes = [
    { label: "Exenta (0 %)", base: capture.exemptBase, tax: 0 },
    { label: "IVA 21 %", base: capture.base21, tax: capture.vat21 },
    { label: "IVA 10 %", base: capture.base10, tax: capture.vat10 },
    { label: "IVA 4 %", base: capture.base4, tax: capture.vat4 },
    { label: "IVA 2 %", base: capture.base2, tax: capture.vat2 },
    ...readOtherVatTaxes(capture.otherVatTaxes).map((tax) => ({
      label: `IVA ${tax.percentage.toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`,
      base: tax.taxableBase,
      tax: tax.taxAmount,
    })),
  ].filter((tax) => [tax.base, tax.tax].some((value) => value != null && Number.isFinite(Number(value)) && Number(value) !== 0))
  const source = capture.source === AccountingInvoiceOrigin.OCR ? "Lectura OCR" :
    capture.source === AccountingInvoiceOrigin.MANUAL ? "Introducción manual" : "No informado"

  return (
    <section className="rounded-md border bg-gray-50/50 p-4" aria-labelledby="accounting-capture-details-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="accounting-capture-details-title" className="font-semibold text-gray-900">Detalles de la factura capturada</h3>
        <span className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-600">Solo consulta</span>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <dl className="grid min-w-0 content-start gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-gray-500">Fecha de factura</dt><dd className="mt-1 text-gray-900">{date(capture.date)}</dd></div>
          <div><dt className="text-xs text-gray-500">Fecha de registro</dt><dd className="mt-1 text-gray-900">{date(capture.createdAt)}</dd></div>
          <div><dt className="text-xs text-gray-500">Entidad de la captura</dt><dd className="mt-1 text-gray-900">{entityLabel(capture.entity)}</dd></div>
          <div><dt className="text-xs text-gray-500">Tipo de documento</dt><dd className="mt-1 text-gray-900">{typeLabel(capture.documentType)}</dd></div>
          <div><dt className="text-xs text-gray-500">Origen de los datos</dt><dd className="mt-1 text-gray-900">{source}</dd></div>
          <div><dt className="text-xs text-gray-500">Forma de pago (documento)</dt><dd className="mt-1 text-gray-900 [overflow-wrap:anywhere]">{text(capture.paymentMethod)}</dd></div>
          <div className="min-w-0 sm:col-span-2"><dt className="text-xs text-gray-500">Concepto</dt><dd className="mt-1 whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">{text(capture.concept)}</dd></div>
        </dl>
        <div className="min-w-0 space-y-3">
          <h4 className="text-sm font-semibold text-gray-900">Desglose fiscal guardado</h4>
          {taxes.length ? (
            <div className="overflow-x-auto">
              <table className="ui-table w-full text-sm tabular-nums" aria-label="Desglose fiscal de la captura">
                <thead><tr><th scope="col">Tipo</th><th scope="col" className="text-right">Base</th><th scope="col" className="text-right">Cuota</th></tr></thead>
                <tbody>{taxes.map((tax, index) => <tr key={`${tax.label}-${index}`}><th scope="row" className="whitespace-nowrap font-normal">{tax.label}</th><td className="text-right">{money(tax.base)}</td><td className="text-right">{money(tax.tax)}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="text-sm text-gray-500">No hay desglose fiscal informado.</p>}
          <dl className="grid grid-cols-2 gap-3 border-t pt-3 text-sm tabular-nums">
            <div><dt className="text-xs text-gray-500">Base total guardada</dt><dd className="mt-1 text-gray-900">{money(capture.totalBase)}</dd></div>
            <div><dt className="text-xs text-gray-500">IVA total guardado</dt><dd className="mt-1 text-gray-900">{money(capture.totalVat)}</dd></div>
            <div><dt className="text-xs text-gray-500">Retención IRPF (a descontar)</dt><dd className="mt-1 text-gray-900">{money(capture.withholdingTax)}</dd></div>
            <div><dt className="text-xs text-gray-500">Total de la factura guardado</dt><dd className="mt-1 font-semibold text-gray-900">{money(capture.invoiceTotal)}</dd></div>
          </dl>
          <p className="text-xs text-gray-500">Datos guardados de la captura. Seleccionar albaranes no los modifica ni registra pagos.</p>
        </div>
      </div>
    </section>
  )
}
