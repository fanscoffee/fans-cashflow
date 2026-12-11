"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import ProductForm from "@/components/inventory/product-form"
import CatalogManager from "@/components/inventory/catalog-manager"
import SuppliersPanel from "@/components/inventory/suppliers-panel"
import SupplierProductPanel from "@/components/inventory/supplier-product-panel"
import ReceiptsPanel from "@/components/inventory/receipts-panel"
import PhysicalInventoryPanel from "@/components/inventory/physical-inventory-panel"
import ProductActions from "@/components/inventory/product-actions"
import RecipeManager from "@/components/inventory/recipe-manager"
import { ShiftOperationsPanel } from "@/components/inventory/shift-operations-panel"

interface InventoryPageProps {
  canDeleteProductsAndSuppliers?: boolean
}

interface SupplierRelation {
  id: string
  supplierId: string
  supplier: { id: string; legalName: string }
  isPrimary: boolean
}

interface SupplierOption {
  id: string
  legalName: string
}

interface Product {
  id: string
  code: string
  eanBarcode: string | null
  posDescription: string
  fullDescription: string
  itemType: string
  family: string
  subfamily: string | null
  section: string
  isPurchasable: boolean
  isWeightBased: boolean
  isPrepared: boolean
  isSellable: boolean
  hasRecipe: boolean
  baseStockUnit: string
  purchaseUnit: string | null
  purchaseToBaseFactor: number | null
  salesUnit: string | null
  salesToBaseFactor: number | null
  netWeightPerUnitGrams: number | null
  presentationFormat: string | null
  baseUnitCost: number | null
  costIncludingVat: number | null
  standardWastePercentage: number | null
  vatCode: string
  vatPercentage: number | null
  purchaseVatPercentage: number | null
  salesVatPercentage: number | null
  pricingMethod: string
  targetMarginPercentage: number | null
  targetRetailPriceIncludingVat: number | null
  fixedRetailPriceIncludingVat: number | null
  appliedRetailPriceIncludingVat: number | null
  appliedRetailPriceExcludingVat: number | null
  profitPerUnit: number | null
  actualMarginPercentage: number | null
  percentagePointDeviation: number | null
  unitDifference: number | null
  pricingDiagnosis: string | null
  stockControl: string
  valuationMethod: string
  minimumStock: number | null
  maximumStock: number | null
  reorderPoint: number | null
  location: string | null
  abcClass: string | null
  batchControl: string
  shelfLifeDays: number | null
  storageConditions: string | null
  allergens: string | null
  status: string
  addedAt: string
  notes: string | null
  suppliers?: SupplierRelation[]
}

type ViewMode = "list" | "create" | "edit" | "catalogs" | "suppliers" | "product-suppliers" | "receipts" | "physical-inventory" | "recipes" | "operations"

type ColumnKey =
  | "code"
  | "description"
  | "type"
  | "family"
  | "supplier"
  | "status"
  | "abcClass"
  | "baseUnitCost"
  | "baseStockUnit"
  | "vatCode"
  | "actualMarginPercentage"
  | "targetMarginPercentage"
  | "appliedRetailPriceIncludingVat"

const COLUMN_OPTIONS: Array<{ key: ColumnKey; label: string; alwaysVisible?: boolean }> = [
  { key: "code", label: "Código" },
  { key: "description", label: "Descripción", alwaysVisible: true },
  { key: "type", label: "Tipo" },
  { key: "family", label: "Familia" },
  { key: "supplier", label: "Proveedor" },
  { key: "status", label: "Estado" },
  { key: "abcClass", label: "Clase" },
  { key: "baseUnitCost", label: "Coste sin IVA" },
  { key: "baseStockUnit", label: "Unidad" },
  { key: "vatCode", label: "Código IVA (compra)" },
  { key: "actualMarginPercentage", label: "Margen real" },
  { key: "targetMarginPercentage", label: "Margen objetivo %" },
  { key: "appliedRetailPriceIncludingVat", label: "Precio de venta con IVA" },
]

const DEFAULT_VISIBLE_COLUMNS: ColumnKey[] = [
  "code",
  "description",
  "type",
  "family",
  "supplier",
  "status",
  "abcClass",
]

const COLUMNS_STORAGE_KEY = "inventory-table-visible-columns"
const COLUMN_KEYS = new Set(COLUMN_OPTIONS.map((column) => column.key))
const PRODUCT_SEARCH_DELAY_MS = 200
const CURRENCY_FORMATTER = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const PERCENTAGE_FORMATTER = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatCurrency(value: number | null) {
  if (value === null || !Number.isFinite(Number(value))) return "—"
  return CURRENCY_FORMATTER.format(Number(value))
}

function formatPercentage(value: number | null) {
  if (value === null || !Number.isFinite(Number(value))) return "—"
  return `${PERCENTAGE_FORMATTER.format(Number(value))} %`
}

const TYPE_COLORS: Record<string, string> = {
  MP: "bg-blue-100 text-blue-800",
  IN: "bg-gray-100 text-gray-800",
  SE: "bg-purple-100 text-purple-800",
  PT: "bg-green-100 text-green-800",
  RV: "bg-orange-100 text-orange-800",
}

const STATUS_COLORS: Record<string, string> = {
  Activo: "bg-green-100 text-green-800",
  Inactivo: "bg-yellow-100 text-yellow-800",
  Descatalogado: "bg-red-100 text-red-800",
}

export default function InventoryPage({ canDeleteProductsAndSuppliers = false }: InventoryPageProps) {
  const [view, setView] = useState<ViewMode>("list")
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [editing, setEditing] = useState<Product | null>(null)
  const [selectedForSuppliers, setSelectedForSuppliers] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [visibleColumns, setVisibleColumns] = useState<Set<ColumnKey>>(
    () => new Set(DEFAULT_VISIBLE_COLUMNS),
  )
  const [draftVisibleColumns, setDraftVisibleColumns] = useState<Set<ColumnKey>>(
    () => new Set(DEFAULT_VISIBLE_COLUMNS),
  )
  const [isColumnModalOpen, setIsColumnModalOpen] = useState(false)
  const [supplierOptions, setSupplierOptions] = useState<SupplierOption[]>([])
  const showColumnsButtonRef = useRef<HTMLButtonElement>(null)
  const closeColumnModalButtonRef = useRef<HTMLButtonElement>(null)

  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("")
  const [sectionFilter, setSectionFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [supplierFilter, setSupplierFilter] = useState("")
  const [page, setPage] = useState(1)
  const [productsRevision, setProductsRevision] = useState(0)
  const pageSize = 50
  const searchQuery = search.trim()
  const isSearchPending = searchQuery !== debouncedSearch

  useEffect(() => {
    if (!isSearchPending) return

    const timeout = window.setTimeout(() => {
      setLoading(true)
      setDebouncedSearch(searchQuery)
      setPage(1)
    }, PRODUCT_SEARCH_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [isSearchPending, searchQuery])

  useEffect(() => {
    if (isSearchPending) return

    const controller = new AbortController()
    const { signal } = controller

    async function loadProducts() {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (debouncedSearch) params.set("search", debouncedSearch)
        if (typeFilter) params.set("itemType", typeFilter)
        if (sectionFilter) params.set("section", sectionFilter)
        if (statusFilter) params.set("status", statusFilter)
        if (supplierFilter) params.set("supplierId", supplierFilter)
        params.set("page", String(page))
        params.set("pageSize", String(pageSize))

        const res = await fetch(`/api/inventario/productos?${params}`, { signal })
        const data = await res.json()
        if (signal.aborted) return
        if (!res.ok) throw new Error(data.error || "Error al cargar los productos")
        setProducts(data.products)
        setTotal(data.total)
        setError(null)
      } catch {
        if (!signal.aborted) setError("Error al cargar los productos")
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    void loadProducts()
    return () => controller.abort()
  }, [isSearchPending, debouncedSearch, typeFilter, sectionFilter, statusFilter, supplierFilter, page, productsRevision])

  const loadSupplierOptions = useCallback(async () => {
    try {
      const res = await fetch("/api/inventario/proveedores?page=1&pageSize=100")
      if (!res.ok) return
      const data = await res.json()
      setSupplierOptions(Array.isArray(data.suppliers) ? data.suppliers : [])
    } catch {
      // Product filtering remains usable without supplier options.
    }
  }, [])

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    loadSupplierOptions()
  }, [loadSupplierOptions])

  useEffect(() => {
    try {
      const savedColumns = window.localStorage.getItem(COLUMNS_STORAGE_KEY)
      if (!savedColumns) return
      const parsedColumns: unknown = JSON.parse(savedColumns)
      if (!Array.isArray(parsedColumns)) return
      const validColumns = parsedColumns.filter(
        (column): column is ColumnKey => typeof column === "string" && COLUMN_KEYS.has(column as ColumnKey),
      )
      const restoredColumns = new Set<ColumnKey>(["description", ...validColumns])
      setVisibleColumns(restoredColumns)
      setDraftVisibleColumns(new Set(restoredColumns))
    } catch {
      // Ignore malformed or unavailable browser storage and keep the default table.
    }
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  const closeColumnModal = useCallback(() => {
    setIsColumnModalOpen(false)
    showColumnsButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isColumnModalOpen) return

    closeColumnModalButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeColumnModal()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isColumnModalOpen, closeColumnModal])

  function openColumnModal() {
    setDraftVisibleColumns(new Set(visibleColumns))
    setIsColumnModalOpen(true)
  }

  function toggleDraftColumn(column: ColumnKey) {
    if (column === "description") return
    setDraftVisibleColumns((currentColumns) => {
      const nextColumns = new Set(currentColumns)
      if (nextColumns.has(column)) nextColumns.delete(column)
      else nextColumns.add(column)
      return nextColumns
    })
  }

  function applyVisibleColumns() {
    const nextColumns = new Set<ColumnKey>(["description", ...draftVisibleColumns])
    setVisibleColumns(nextColumns)
    try {
      window.localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify([...nextColumns]))
    } catch {
      // The table still updates when browser storage is unavailable.
    }
    closeColumnModal()
  }

  function refreshProducts() {
    setProductsRevision((revision) => revision + 1)
  }

  async function handleCreate(data: Record<string, unknown>) {
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch("/api/inventario/productos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        const result = await res.json()
        setError(result.error || "Error al crear el producto")
        return false
      }
      setSuccess("Producto creado correctamente")
      setView("list")
      refreshProducts()
      return true
    } catch {
      setError("Error al conectar con el servidor")
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdate(data: Record<string, unknown>) {
    if (!editing) return false
    setSaving(true)
    setError(null)
    setSuccess(null)
    const productData = { ...data }
    delete productData.confirmDuplicate
    try {
      const res = await fetch(`/api/inventario/productos/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(productData),
      })
      if (!res.ok) {
        const result = await res.json()
        setError(result.error || "Error al actualizar el producto")
        return false
      }
      setSuccess("Producto actualizado correctamente")
      setView("list")
      setEditing(null)
      refreshProducts()
      return true
    } catch {
      setError("Error al conectar con el servidor")
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!canDeleteProductsAndSuppliers) return
    if (!confirm("¿Estás seguro de que quieres eliminar este producto?")) return
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(`/api/inventario/productos/${id}`, { method: "DELETE" })
      if (!res.ok) {
        const result = await res.json()
        setError(result.error || "Error al eliminar el producto")
        return
      }
      setSuccess("Producto eliminado")
      refreshProducts()
    } catch {
      setError("Error al conectar con el servidor")
    }
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>
      )}
      {success && (
        <div className="rounded-md bg-green-50 p-3 text-sm text-green-600">{success}</div>
      )}

      {view === "list" && (
        <>
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              onClick={() => { setView("create"); setEditing(null) }}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:w-auto"
            >
              + Nuevo producto
            </button>
            <button
              onClick={() => setView("catalogs")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Catálogos
            </button>
            <button
              onClick={() => setView("suppliers")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Proveedores
            </button>
            <button
              onClick={() => setView("receipts")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Recepciones
            </button>
            <button
              onClick={() => setView("physical-inventory")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Inventario Físico
            </button>
            <button
              onClick={() => setView("recipes")}
              className="w-full rounded-md border border-indigo-300 px-4 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-50 sm:w-auto"
            >
              Recetas
            </button>
            <button
              onClick={() => setView("operations")}
              className="w-full rounded-md border border-amber-300 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 sm:w-auto"
            >
              Producción y mermas
            </button>
            <span className="text-center text-sm text-gray-500 sm:ml-auto">
              {total} producto{total !== 1 ? "s" : ""}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap lg:grid lg:grid-cols-6">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-preserve-input="true"
              placeholder="Buscar por código o descripción..."
              className="w-full min-w-0 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:min-w-[200px] sm:flex-1 lg:col-span-2"
            />
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
            >
              <option value="">Todos los tipos</option>
              <option value="MP">MP - Materia prima</option>
              <option value="IN">IN - Insumo</option>
              <option value="SE">SE - Semielaborado</option>
              <option value="PT">PT - Producto terminado</option>
              <option value="RV">RV - Reventa</option>
            </select>
            <select
              value={sectionFilter}
              onChange={(e) => { setSectionFilter(e.target.value); setPage(1) }}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
            >
              <option value="">Todas las secciones</option>
              <option value="Panadería">Panadería</option>
              <option value="Pastelería/Obrador">Pastelería/Obrador</option>
              <option value="Salados">Salados</option>
              <option value="Cafetería">Cafetería</option>
              <option value="Reventa">Reventa</option>
              <option value="General">General</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
            >
              <option value="">Todos los estados</option>
              <option value="Activo">Activo</option>
              <option value="Inactivo">Inactivo</option>
              <option value="Descatalogado">Descatalogado</option>
            </select>
            <select
              aria-label="Filtrar por proveedor"
              value={supplierFilter}
              onChange={(e) => { setSupplierFilter(e.target.value); setPage(1) }}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 sm:w-auto"
            >
              <option value="">Todos los proveedores</option>
              {supplierOptions.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.legalName}</option>
              ))}
            </select>
          </div>

          <div className="flex justify-end">
            <button
              ref={showColumnsButtonRef}
              type="button"
              onClick={openColumnModal}
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 sm:w-auto"
            >
              Mostrar columnas
            </button>
          </div>

          {loading || isSearchPending ? (
            <p className="text-sm text-gray-500">Cargando productos...</p>
          ) : products.length === 0 ? (
            <p className="text-sm text-gray-500">No se encontraron productos.</p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border bg-white">
                <table className="w-full min-w-max text-left text-sm sm:min-w-0">
                  <thead>
                    <tr className="border-b bg-gray-50 text-xs font-medium text-gray-500">
                      {visibleColumns.has("code") && <th className="px-3 py-2">Código</th>}
                      <th className="px-3 py-2">Descripción</th>
                      {visibleColumns.has("type") && <th className="px-3 py-2">Tipo</th>}
                      {visibleColumns.has("family") && <th className="px-3 py-2">Familia</th>}
                      {visibleColumns.has("supplier") && <th className="px-3 py-2">Proveedor</th>}
                      {visibleColumns.has("status") && <th className="px-3 py-2">Estado</th>}
                      {visibleColumns.has("abcClass") && <th className="px-3 py-2">Clase</th>}
                      {visibleColumns.has("baseUnitCost") && <th className="px-3 py-2">Coste sin IVA</th>}
                      {visibleColumns.has("baseStockUnit") && <th className="px-3 py-2">Unidad</th>}
                      {visibleColumns.has("vatCode") && <th className="px-3 py-2">Código IVA (compra)</th>}
                      {visibleColumns.has("actualMarginPercentage") && <th className="px-3 py-2">Margen real</th>}
                      {visibleColumns.has("targetMarginPercentage") && <th className="px-3 py-2">Margen objetivo %</th>}
                      {visibleColumns.has("appliedRetailPriceIncludingVat") && <th className="px-3 py-2">Precio de venta con IVA</th>}
                      <th className="px-3 py-2 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50">
                        {visibleColumns.has("code") && <td className="px-3 py-2 font-mono text-xs text-gray-900">{p.code}</td>}
                        <td className="px-3 py-2 text-gray-900">{p.posDescription}</td>
                        {visibleColumns.has("type") && <td className="px-3 py-2">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[p.itemType] || ""}`}>
                            {p.itemType}
                          </span>
                        </td>}
                        {visibleColumns.has("family") && <td className="px-3 py-2 text-gray-600">{p.family}</td>}
                        {visibleColumns.has("supplier") && <td className="px-3 py-2 text-gray-600">
                          {p.suppliers && p.suppliers.length > 0
                            ? p.suppliers[0].supplier.legalName
                            : "—"}
                        </td>}
                        {visibleColumns.has("status") && <td className="px-3 py-2">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[p.status] || ""}`}>
                            {p.status}
                          </span>
                        </td>}
                        {visibleColumns.has("abcClass") && <td className="px-3 py-2 text-gray-600">{p.abcClass || "—"}</td>}
                        {visibleColumns.has("baseUnitCost") && <td className="px-3 py-2 text-gray-600">{formatCurrency(p.baseUnitCost)}</td>}
                        {visibleColumns.has("baseStockUnit") && <td className="px-3 py-2 text-gray-600">{p.baseStockUnit || "—"}</td>}
                        {visibleColumns.has("vatCode") && <td className="px-3 py-2 text-gray-600">{p.vatCode || "—"}</td>}
                        {visibleColumns.has("actualMarginPercentage") && <td className="px-3 py-2 text-gray-600">{formatPercentage(p.actualMarginPercentage)}</td>}
                        {visibleColumns.has("targetMarginPercentage") && <td className="px-3 py-2 text-gray-600">{formatPercentage(p.targetMarginPercentage)}</td>}
                        {visibleColumns.has("appliedRetailPriceIncludingVat") && <td className="px-3 py-2 text-gray-600">{formatCurrency(p.appliedRetailPriceIncludingVat)}</td>}
                         <td className="px-3 py-2 text-right">
                           <ProductActions
                             onEdit={() => { setEditing(p); setView("edit") }}
                             onSuppliers={() => { setSelectedForSuppliers(p); setView("product-suppliers") }}
                             onDelete={() => void handleDelete(p.id)}
                             canDelete={canDeleteProductsAndSuppliers}
                           />
                         </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="rounded-md border border-gray-600 px-3 py-1 text-sm font-medium text-gray-800 hover:bg-gray-100 disabled:cursor-not-allowed disabled:border-gray-500 disabled:bg-gray-100 disabled:text-gray-600"
                  >
                    Anterior
                  </button>
                  <span className="text-sm text-gray-600">
                    Página {page} de {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="rounded-md border border-gray-600 px-3 py-1 text-sm font-medium text-gray-800 hover:bg-gray-100 disabled:cursor-not-allowed disabled:border-gray-500 disabled:bg-gray-100 disabled:text-gray-600"
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </>
          )}

          {isColumnModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) closeColumnModal()
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="column-modal-title"
                className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 shadow-xl"
              >
                <div className="flex items-center justify-between gap-4">
                  <h2 id="column-modal-title" className="text-lg font-semibold text-gray-900">
                    Mostrar columnas
                  </h2>
                  <button
                    ref={closeColumnModalButtonRef}
                    type="button"
                    onClick={closeColumnModal}
                    aria-label="Cerrar modal"
                    className="rounded-md px-2 py-1 text-xl leading-none text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                  >
                    ×
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {COLUMN_OPTIONS.map((column) => (
                    <label key={column.key} className="flex items-center gap-3 text-sm text-gray-800">
                      <input
                        type="checkbox"
                        checked={column.alwaysVisible || draftVisibleColumns.has(column.key)}
                        disabled={column.alwaysVisible}
                        onChange={() => toggleDraftColumn(column.key)}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                      <span>{column.label}</span>
                    </label>
                  ))}
                </div>

                <div className="mt-6 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeColumnModal}
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={applyVisibleColumns}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {view === "create" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Nuevo producto</h2>
          <ProductForm onSubmit={handleCreate} onCancel={() => setView("list")} saving={saving} />
        </div>
      )}

      {view === "edit" && editing && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Editar: {editing.code}
          </h2>
          <ProductForm
            initialValues={editing}
            onSubmit={handleUpdate}
            onCancel={() => { setView("list"); setEditing(null) }}
            saving={saving}
          />
        </div>
      )}

      {view === "catalogs" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Gestión de catálogos</h2>
            <button
              onClick={() => setView("list")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Volver
            </button>
          </div>
          <CatalogManager />
        </div>
      )}

      {view === "suppliers" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Gestión de proveedores</h2>
            <button
              onClick={() => setView("list")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Volver
            </button>
          </div>
           <SuppliersPanel canDelete={canDeleteProductsAndSuppliers} />
        </div>
      )}

      {view === "product-suppliers" && selectedForSuppliers && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <SupplierProductPanel
            productId={selectedForSuppliers.id}
            productCode={selectedForSuppliers.code}
            onClose={() => { setView("list"); setSelectedForSuppliers(null); refreshProducts() }}
          />
        </div>
      )}

      {view === "receipts" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Recepciones de Inventario</h2>
            <button
              onClick={() => setView("list")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Volver
            </button>
          </div>
          <ReceiptsPanel canEdit canReview />
        </div>
      )}

      {view === "physical-inventory" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Inventario Físico</h2>
            <button
              onClick={() => setView("list")}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Volver
            </button>
          </div>
          <PhysicalInventoryPanel />
        </div>
      )}

      {view === "recipes" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Gestión de recetas</h2>
              <p className="text-sm text-gray-500">Versiones inmutables y consumos por unidad producida.</p>
            </div>
            <button onClick={() => setView("list")} className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto">Volver</button>
          </div>
          <RecipeManager />
        </div>
      )}

      {view === "operations" && (
        <div className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Operaciones fuera de turno</h2>
              <p className="text-sm text-gray-500">Registros administrativos, ajustes iniciales y correcciones auditables en Cafetería.</p>
            </div>
            <button onClick={() => setView("list")} className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto">Volver</button>
          </div>
          <ShiftOperationsPanel isOpen userRole="ADMIN" />
        </div>
      )}
    </div>
  )
}
