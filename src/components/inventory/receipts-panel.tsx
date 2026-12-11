"use client"

import { useState, useEffect, useMemo } from "react"
import ReceiptForm, { type ReceiptFormValues } from "./receipt-form"
import { GENERIC_RECEIPT_PRODUCT_LABEL, GENERIC_RECEIPT_UNIT } from "@/lib/reception-input"
import { calculateReceiptAmounts, lineVatPercentage, unitPriceIncludingVat } from "@/lib/receipt-amounts"

interface Supplier {
  id: string
  legalName: string
}

interface ReceiptLine {
  id: string
  receivedQuantity: number
  packageCount?: number
  unitPrice: number
  batch: string | null
  dueDate: string | null
  genericDescription?: string | null
  genericVatPercentage?: number | string | null
  product: {
    id: string
    code: string
    posDescription: string
    purchaseUnit: string | null
    isWeightBased?: boolean
    itemType: string
    purchaseVatPercentage: number | string | null
    vatPercentage: number | string | null
  } | null
}

interface Receipt {
  id: string
  deliveryNoteCode: string
  receivedAt: string
  updatedAt: string
  reviewedAt?: string | null
  reviewedBy?: { name: string | null } | null
  transportCost: number | string
  notes: string | null
  supplier: { id?: string; legalName: string }
  receivedBy: { name: string } | null
  invoice?: {
    id: string
    series: string
    number: string
    workflowStatus: string
    accountingInvoice?: { id: string; invoiceNumber?: string; reconciliationStatus: string } | null
  } | null
  _count: { lines: number }
  lines?: ReceiptLine[]
}

type ReceiptsPanelProps = {
  canDelete?: boolean
  canEdit?: boolean
  canReview?: boolean
  initialView?: "list" | "create"
}

interface ReceiptPage {
  receipts: Receipt[]
  total: number
  page: number
  reviewCounts?: { pending: number; reviewed: number }
}

const PAGE_SIZE = 20

function dateInputValue(value: string) {
  return value.slice(0, 10)
}

function workflowLabel(value: string) {
  const labels: Record<string, string> = {
    DRAFT: "Borrador",
    IN_REVIEW: "En cotejo",
    ISSUE: "Incidencia",
    CONFIRMED: "Conformada",
    PARTIALLY_CONFIRMED: "Parcialmente conformada",
    VOID: "Anulada",
    BORRADOR: "Borrador",
    EN_COTEJO: "En cotejo",
    INCIDENCIA: "Incidencia",
    CONFORMADA: "Conformada",
    PARCIALMENTE_CONFORMADA: "Parcialmente conformada",
    ANULADA: "Anulada",
  }
  return labels[value] || value
}

function formatVatPercentage(percentage: number) {
  return Number.isInteger(percentage) ? String(percentage) : percentage.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
}

function vatLabel(percentage: number) {
  return percentage === 0 ? "Sin IVA" : `IVA ${formatVatPercentage(percentage)}%`
}

function vatBreakdown(lines: ReceiptLine[]) {
  const totals = new Map<number, { percentage: number; base: number; vat: number; total: number }>()

  for (const line of lines) {
    const percentage = lineVatPercentage(line)
    const base = Number(line.receivedQuantity) * Number(line.unitPrice)
    const total = Number(line.receivedQuantity) * unitPriceIncludingVat(line)
    const current = totals.get(percentage) || { percentage, base: 0, vat: 0, total: 0 }
    current.base += base
    current.total += total
    current.vat += total - base
    totals.set(percentage, current)
  }

  return Array.from(totals.values()).sort((left, right) => left.percentage - right.percentage)
}

function toReceiptFormValues(receipt: Receipt): ReceiptFormValues {
  return {
    supplierId: receipt.supplier.id || "",
    deliveryNoteCode: receipt.deliveryNoteCode,
    receivedAt: dateInputValue(receipt.receivedAt),
    transportCost: Number(receipt.transportCost || 0),
    notes: receipt.notes || "",
    lines: (receipt.lines || []).map((line) => ({
      productId: line.product?.id ?? null,
      ...(!line.product ? {
        genericDescription: line.genericDescription ?? "",
        genericVatPercentage: line.genericVatPercentage == null ? null : Number(line.genericVatPercentage),
      } : {}),
      receivedQuantity: Number(line.receivedQuantity),
      packageCount: Number(line.packageCount ?? 1),
      unitPrice: Number(line.unitPrice),
      batch: line.batch || "",
      dueDate: line.dueDate ? dateInputValue(line.dueDate) : "",
    })),
  }
}

export default function ReceiptsPanel({ canDelete = true, canEdit = false, canReview = false, initialView = "list" }: ReceiptsPanelProps) {
  const [view, setView] = useState<"list" | "create" | "edit" | "detail">(initialView)
  const [receiptPage, setReceiptPage] = useState<ReceiptPage | null>(null)
  const [page, setPage] = useState(1)
  const [listRevision, setListRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [saving, setSaving] = useState(false)

  const [search, setSearch] = useState("")
  const [supplierFilter, setSupplierFilter] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [reviewFilter, setReviewFilter] = useState("")
  const [savingReview, setSavingReview] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const editValues = useMemo(() => selectedReceipt ? toReceiptFormValues(selectedReceipt) : undefined, [selectedReceipt])

  useEffect(() => {
    fetch("/api/inventario/proveedores?pageSize=200")
      .then((r) => r.json())
      .then((d) => setSuppliers(d.suppliers || []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function loadReceipts() {
      setLoading(true)
      setListError("")
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
        if (search) params.set("search", search)
        if (supplierFilter) params.set("supplierId", supplierFilter)
        if (startDate) params.set("startDate", startDate)
        if (endDate) params.set("endDate", endDate)
        if (canReview && reviewFilter) params.set("review", reviewFilter)

        const r = await fetch(`/api/inventario/recepciones?${params}`, { signal })
        if (!r.ok) throw new Error("Error al cargar recepciones")
        const data = await r.json()
        if (!signal.aborted) setReceiptPage(data)
      } catch (e) {
        if (!signal.aborted) setListError(e instanceof Error ? e.message : "Error al cargar recepciones")
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    void loadReceipts()
    return () => controller.abort()
  }, [search, supplierFilter, startDate, endDate, canReview, reviewFilter, page, listRevision])

  function refreshReceipts() {
    setListRevision((revision) => revision + 1)
  }

  const handleCreate = async (data: ReceiptFormValues) => {
    setSaving(true)
    setError("")
    setSuccess("")
    try {
      const r = await fetch("/api/inventario/recepciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!r.ok) {
        const d = await r.json()
        throw new Error(d.error || "Error al crear recepción")
      }
      setSuccess("Recepción registrada correctamente")
      setView("list")
      refreshReceipts()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido")
    } finally {
      setSaving(false)
    }
  }

  const handleUpdate = async (data: ReceiptFormValues) => {
    if (!selectedReceipt) return
    setSaving(true)
    setError("")
    setSuccess("")
    try {
      const r = await fetch(`/api/inventario/recepciones/${selectedReceipt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!r.ok) {
        const d = await r.json()
        throw new Error(d.error || "Error al modificar recepción")
      }
      setSuccess(canReview && selectedReceipt.reviewedAt
        ? "Recepción modificada. Vuelve a estar pendiente de revisión."
        : "Recepción modificada correctamente")
      setSelectedReceipt(null)
      setView("list")
      refreshReceipts()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!canDelete) return
    if (!confirm("¿Eliminar esta recepción?")) return
    setError("")
    setSuccess("")
    try {
      const r = await fetch(`/api/inventario/recepciones/${id}`, { method: "DELETE" })
      if (!r.ok) throw new Error("Error al eliminar recepción")
      setSuccess("Recepción eliminada")
      refreshReceipts()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido")
    }
  }

  const handleViewDetail = async (id: string) => {
    setDetailLoading(true)
    setError("")
    setSuccess("")
    try {
      const r = await fetch(`/api/inventario/recepciones/${id}`)
      if (!r.ok) throw new Error("Error al cargar detalle")
      const d = await r.json()
      setSelectedReceipt(d)
      setView("detail")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido")
    } finally {
      setDetailLoading(false)
    }
  }

  const handleEdit = async (id: string) => {
    setDetailLoading(true)
    setError("")
    try {
      const r = await fetch(`/api/inventario/recepciones/${id}`)
      if (!r.ok) throw new Error("Error al cargar recepción")
      const d = await r.json()
      setSelectedReceipt(d)
      setView("edit")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido")
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleReview(receipt: Receipt, reviewed: boolean) {
    setSavingReview(true)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`/api/inventario/recepciones/${receipt.id}/revision`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewed, updatedAt: receipt.updatedAt }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (response.status === 404 || response.status === 409) {
          setSelectedReceipt(null)
          setView("list")
          refreshReceipts()
        }
        throw new Error(result.error || "No se pudo guardar la revisión")
      }
      const { reviewedAt, reviewedBy, updatedAt } = result
      const review = { reviewedAt, reviewedBy, updatedAt }
      setSelectedReceipt((current) => current?.id === receipt.id ? { ...current, ...review } : current)
      setReceiptPage((current) => current && {
        ...current,
        receipts: current.receipts.map((row) => row.id === receipt.id ? { ...row, ...review } : row),
      })
      setSuccess(reviewed ? "Recepción marcada como revisada" : "Recepción pendiente de revisión")
      refreshReceipts()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la revisión")
    } finally {
      setSavingReview(false)
    }
  }

  function reviewCheckbox(receipt: Receipt) {
    return (
      <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium text-gray-700">
        <input
          type="checkbox"
          checked={Boolean(receipt.reviewedAt)}
          onChange={(event) => void handleReview(receipt, event.target.checked)}
          aria-label={`Revisión del albarán ${receipt.deliveryNoteCode}`}
          disabled={savingReview || detailLoading || (view === "list" && loading)}
          className="h-4 w-4 accent-green-700"
        />
        <span className={receipt.reviewedAt ? "text-green-700" : "text-gray-600"}>
          {receipt.reviewedAt ? "Revisada" : "Pendiente"}
        </span>
      </label>
    )
  }

  const receipts = receiptPage?.receipts ?? []
  const total = receiptPage?.total ?? 0
  const displayedPage = receiptPage?.page ?? page
  const reviewCounts = receiptPage?.reviewCounts
  const totalPages = Math.ceil(total / PAGE_SIZE)

  if (view === "create" || view === "edit") {
    return (
      <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{view === "edit" ? "Modificar recepción" : "Nueva recepción"}</h2>
          <button
            onClick={() => setView(view === "edit" ? "detail" : "list")}
            className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
          >
            Volver
          </button>
        </div>
        {error && (
          <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>
        )}
        <ReceiptForm
          key={view === "edit" ? `edit-${selectedReceipt?.id}` : "create"}
          initialValues={view === "edit" ? editValues : undefined}
          onSubmit={view === "edit" ? handleUpdate : handleCreate}
          onCancel={() => setView(view === "edit" ? "detail" : "list")}
          saving={saving}
        />
      </div>
    )
  }

  if (view === "detail" && selectedReceipt) {
    const lines = selectedReceipt.lines || []
    const breakdown = vatBreakdown(lines)
    const amounts = calculateReceiptAmounts({ lines, transportCost: selectedReceipt.transportCost })
    const weightedPackageCount = lines.reduce(
      (sum, l) => sum + (l.product?.isWeightBased ? Number(l.packageCount ?? 1) : 0),
      0,
    )
    return (
      <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            Albarán: {selectedReceipt.deliveryNoteCode}
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            {canEdit && !selectedReceipt.invoice && (
              <button
                onClick={() => setView("edit")}
                disabled={savingReview}
                className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
              >
                Modificar
              </button>
            )}
            <button
              onClick={() => { setView("list"); setSelectedReceipt(null) }}
              disabled={savingReview}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:w-auto"
            >
              Volver
            </button>
          </div>
        </div>

        {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        {success && <p role="status" className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-700">{success}</p>}
        {canReview && (
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-gray-50 p-3">
            <p className="text-sm font-semibold text-gray-900">Revisión</p>
            {reviewCheckbox(selectedReceipt)}
            {selectedReceipt.reviewedAt && (
              <p className="text-xs text-gray-600">
                {new Date(selectedReceipt.reviewedAt).toLocaleString("es-ES")}
                {selectedReceipt.reviewedBy?.name && ` · ${selectedReceipt.reviewedBy.name}`}
              </p>
            )}
          </div>
        )}

        <div className="mb-4 grid grid-cols-1 gap-3 text-sm min-[420px]:grid-cols-2 sm:grid-cols-4">
          <div>
            <span className="text-gray-500">Proveedor</span>
            <p className="font-medium text-gray-900">{selectedReceipt.supplier.legalName}</p>
          </div>
          <div>
            <span className="text-gray-500">Fecha</span>
            <p className="font-medium text-gray-900">
              {new Date(selectedReceipt.receivedAt).toLocaleDateString("es-ES")}
            </p>
          </div>
          <div>
            <span className="text-gray-500">Registrado por</span>
            <p className="font-medium text-gray-900">{selectedReceipt.receivedBy?.name || "—"}</p>
          </div>
          {selectedReceipt.notes && (
            <div>
              <span className="text-gray-500">Notas</span>
              <p className="font-medium text-gray-900">{selectedReceipt.notes}</p>
            </div>
          )}
        </div>

        {selectedReceipt.invoice && (
          <div className="mb-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            <p className="font-semibold">Factura vinculada</p>
            <p className="mt-1">{selectedReceipt.invoice.series ? `${selectedReceipt.invoice.series}/` : ""}{selectedReceipt.invoice.number} · estado {workflowLabel(selectedReceipt.invoice.workflowStatus)}</p>
            {selectedReceipt.invoice.accountingInvoice && <a href={`/gestoria?capturaId=${selectedReceipt.invoice.accountingInvoice.id}`} className="mt-1 inline-block font-medium underline">Ver captura de gestoría</a>}
            <p className="mt-1 text-xs">Este albarán no se puede modificar ni eliminar mientras conserve el vínculo.</p>
          </div>
        )}

        {detailLoading ? (
          <p className="text-sm text-gray-500">Cargando líneas...</p>
        ) : (
          <div className="overflow-x-auto rounded-md border bg-white">
            <table className="w-full min-w-max text-left text-sm sm:min-w-0">
              <thead>
                <tr className="border-b bg-gray-50 text-xs font-medium text-gray-500">
                  <th className="px-3 py-2">Código</th>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2">Tipo</th>
                  <th className="px-3 py-2 text-right">Cantidad</th>
                  <th className="px-3 py-2">UoM</th>
                  <th className="px-3 py-2 text-right">Bandejas / elementos</th>
                  <th className="px-3 py-2 text-center">IVA</th>
                  <th className="px-3 py-2 text-right" title="IVA incluido según la línea">Coste Unit. con IVA</th>
                  <th className="px-3 py-2 text-right">Subtotal con IVA</th>
                  <th className="px-3 py-2 text-right">Subtotal sin IVA</th>
                  <th className="px-3 py-2">Lote</th>
                  <th className="px-3 py-2">Vencimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {lines.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-xs text-gray-900">{l.product?.code ?? "—"}</td>
                    <td className="px-3 py-2 text-gray-900">{l.product?.posDescription ?? l.genericDescription}</td>
                    <td className="px-3 py-2 text-xs text-gray-600">{l.product?.itemType ?? GENERIC_RECEIPT_PRODUCT_LABEL}</td>
                    <td className="px-3 py-2 text-right text-gray-900">{Number(l.receivedQuantity)}</td>
                    <td className="px-3 py-2 text-xs text-gray-600">{l.product ? l.product.purchaseUnit : GENERIC_RECEIPT_UNIT}</td>
                    <td className="px-3 py-2 text-right text-gray-900">{l.product?.isWeightBased ? Number(l.packageCount ?? 1) : "—"}</td>
                    <td className="px-3 py-2 text-center">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${lineVatPercentage(l) === 0 ? "bg-gray-100 text-gray-600" : "bg-blue-50 text-blue-700"}`}>
                        {vatLabel(lineVatPercentage(l))}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-gray-900">
                      {unitPriceIncludingVat(l).toFixed(4)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-gray-900">
                      {(Number(l.receivedQuantity) * unitPriceIncludingVat(l)).toFixed(2)} €
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-gray-900">
                      {(Number(l.receivedQuantity) * Number(l.unitPrice)).toFixed(2)} €
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">{l.batch || "—"}</td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {l.dueDate
                        ? new Date(l.dueDate).toLocaleDateString("es-ES")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-gray-50">
                  <td colSpan={8} className="px-3 py-2 text-right text-sm font-semibold text-gray-900">
                    Productos con IVA:
                  </td>
                  <td className="px-3 py-2 text-right text-sm font-bold text-gray-900">
                    {amounts.productsWithVat.toFixed(2)} €
                  </td>
                  <td></td>
                  <td colSpan={2}></td>
                </tr>
                <tr>
                  <td colSpan={8} className="px-3 py-2 text-right text-sm font-semibold text-gray-900">
                    Productos sin IVA:
                  </td>
                  <td></td>
                  <td className="px-3 py-2 text-right text-sm font-bold text-gray-900">
                    {amounts.base.toFixed(2)} €
                  </td>
                  <td colSpan={2}></td>
                </tr>
                <tr className="border-t bg-white">
                  <td colSpan={12} className="px-3 py-3">
                    <div className="space-y-2">
                      <p className="text-right text-sm font-semibold text-gray-900">Desglose por IVA</p>
                      <div className="grid grid-cols-1 gap-2 text-left min-[640px]:grid-cols-2 min-[1024px]:grid-cols-3">
                        {breakdown.map((item) => (
                          <div key={item.percentage} className="rounded-md border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700">
                            <p className="font-semibold text-gray-900">{vatLabel(item.percentage)}</p>
                            <div className="mt-1 grid grid-cols-3 gap-2">
                              <div><span className="block text-gray-500">Base</span><span className="font-medium">{item.base.toFixed(2)} €</span></div>
                              <div><span className="block text-gray-500">Cuota</span><span className="font-medium">{item.vat.toFixed(2)} €</span></div>
                              <div><span className="block text-gray-500">Total</span><span className="font-medium">{item.total.toFixed(2)} €</span></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td colSpan={8} className="px-3 py-2 text-right text-sm font-semibold text-gray-900">
                    Transporte:
                  </td>
                  <td className="px-3 py-2 text-right text-sm font-bold text-gray-900">
                    {amounts.transport.toFixed(2)} €
                  </td>
                  <td></td>
                  <td colSpan={2}></td>
                </tr>
                <tr className="border-t bg-gray-50">
                  <td colSpan={8} className="px-3 py-2 text-right text-sm font-semibold text-gray-900">
                    Total albarán:
                  </td>
                  <td className="px-3 py-2 text-right text-sm font-bold text-gray-900">
                    {amounts.total.toFixed(2)} €
                  </td>
                  <td></td>
                  <td colSpan={2}></td>
                </tr>
                {weightedPackageCount > 0 && (
                  <tr>
                    <td colSpan={12} className="px-3 py-2 text-right text-xs text-gray-600">
                      Bandejas / elementos: {weightedPackageCount}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>
      )}
      {success && (
        <div role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-600">{success}</div>
      )}

      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          onClick={() => setView("create")}
          disabled={savingReview}
          className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
        >
          + Nueva recepción
        </button>
        {!loading && !listError && (
          <div className="text-center text-sm text-gray-500 sm:ml-auto sm:text-right">
            <p>{total} {total === 1 ? "recepción" : "recepciones"}</p>
            {canReview && reviewCounts && (
              <p className="text-xs">Pendientes: {reviewCounts.pending} · Revisadas: {reviewCounts.reviewed}</p>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="Buscar por albarán..."
          className="w-full min-w-0 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:min-w-[180px] sm:flex-1"
        />
        <select
          value={supplierFilter}
          onChange={(e) => { setSupplierFilter(e.target.value); setPage(1) }}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
        >
          <option value="">Todos los proveedores</option>
          {suppliers.map((p) => (
            <option key={p.id} value={p.id}>{p.legalName}</option>
          ))}
        </select>
        <label className="text-xs font-medium text-gray-600">
          Desde
          <input
            type="date"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setPage(1) }}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
          />
        </label>
        <label className="text-xs font-medium text-gray-600">
          Hasta
          <input
            type="date"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setPage(1) }}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
          />
        </label>
        {canReview && (
          <label className="text-xs font-medium text-gray-600">
            Revisión
            <select
              value={reviewFilter}
              onChange={(e) => { setReviewFilter(e.target.value); setPage(1) }}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
            >
              <option value="">Todas</option>
              <option value="pending">Pendientes de revisar</option>
              <option value="reviewed">Revisadas</option>
            </select>
          </label>
        )}
      </div>

      {loading && !receiptPage ? (
        <p className="text-sm text-gray-500">Cargando recepciones...</p>
      ) : listError ? (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-600">{listError}</p>
      ) : receipts.length === 0 ? (
        <p className="text-sm text-gray-500">{canReview && reviewFilter === "pending"
          ? "No hay recepciones pendientes de revisar con estos filtros."
          : "No se encontraron recepciones."}</p>
      ) : (
        <>
          <div aria-busy={loading} className="overflow-x-auto rounded-md border bg-white [scrollbar-width:thin]">
            <table className="w-full min-w-max text-left text-sm sm:min-w-0">
              <thead>
                <tr className="border-b bg-gray-50 text-xs font-medium text-gray-500">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Albarán</th>
                  {canReview && <th className="px-3 py-2">Revisión</th>}
                  <th className="px-3 py-2">Proveedor</th>
                  <th className="px-3 py-2 text-center">Líneas</th>
                  <th className="px-3 py-2">Registrado por</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {receipts.map((rec) => (
                  <tr key={rec.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-900">
                      {new Date(rec.receivedAt).toLocaleDateString("es-ES")}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs font-medium text-gray-900">
                      {rec.deliveryNoteCode}
                    </td>
                    {canReview && <td className="px-3 py-2">{reviewCheckbox(rec)}</td>}
                    <td className="px-3 py-2 text-gray-900">{rec.supplier.legalName}{rec.invoice && <span className="mt-1 block text-xs font-medium text-blue-700">Factura vinculada · {rec.invoice.series ? `${rec.invoice.series}/` : ""}{rec.invoice.number}{rec.invoice.accountingInvoice && <a href={`/gestoria?capturaId=${rec.invoice.accountingInvoice.id}`} className="ml-1 underline">Ver captura</a>}</span>}</td>
                    <td className="px-3 py-2 text-center text-gray-600">{rec._count.lines}</td>
                    <td className="px-3 py-2 text-gray-600">{rec.receivedBy?.name || "—"}</td>
                    <td className="px-3 py-2 text-right">
                      {canEdit && !rec.invoice && (
                        <button
                          onClick={() => void handleEdit(rec.id)}
                          disabled={savingReview || loading}
                          className="mr-2 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        >
                          Modificar
                        </button>
                      )}
                      <button
                        onClick={() => handleViewDetail(rec.id)}
                        disabled={savingReview || loading}
                        className="mr-2 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                      >
                        Ver
                      </button>
                      {canDelete && !rec.invoice && (
                        <button
                          onClick={() => handleDelete(rec.id)}
                          disabled={savingReview || loading}
                          className="text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                        >
                          Eliminar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setPage(displayedPage - 1)}
                disabled={loading || savingReview || displayedPage === 1}
                className="rounded-md border px-3 py-1 text-sm disabled:opacity-50"
              >
                Anterior
              </button>
              <span className="text-sm text-gray-600">
                Página {displayedPage} de {totalPages}
              </span>
              <button
                onClick={() => setPage(displayedPage + 1)}
                disabled={loading || savingReview || displayedPage === totalPages}
                className="rounded-md border px-3 py-1 text-sm disabled:opacity-50"
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
