"use client"

import { useState, useEffect, useMemo } from "react"
import { useSession } from "next-auth/react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import AppHeader from "@/components/app-header"
import { toFixed } from "@/lib/money"
import { canCorrectFundAdditions, type FundAdditionRecord, type FundCorrectionPreview } from "@/lib/fund-corrections"
import FundCorrectionPanel from "@/components/fund-correction-panel"

const fundSchema = z.object({
  amount: z.number().min(0.01, "El monto debe ser mayor a 0"),
  description: z.string().optional(),
})

type FundFormData = z.infer<typeof fundSchema>

const PAGE_SIZE = 10

async function loadFundData(signal?: AbortSignal): Promise<[FundAdditionRecord[], number]> {
  const [additions, fund] = await Promise.all([
    fetch("/api/fund-additions", { cache: "no-store", signal }),
    fetch("/api/fund", { cache: "no-store", signal }),
  ])
  const [additionData, fundData] = await Promise.all([additions.json(), fund.json()])
  if (!additions.ok || !fund.ok) throw new Error(additionData.error || fundData.error || "No se pudo actualizar el fondo")
  return [additionData, fundData.fund]
}

export default function FundPage() {
  const { status, data: session } = useSession()
  const allowed = canCorrectFundAdditions(session?.user?.role)
  const [additions, setAdditions] = useState<FundAdditionRecord[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [fund, setFund] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [selectedAddition, setSelectedAddition] = useState<FundAdditionRecord | null>(null)
  const [loadError, setLoadError] = useState("")
  const [revision, setRevision] = useState(0)

  // Filters
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [searchText, setSearchText] = useState("")
  const [page, setPage] = useState(1)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FundFormData>({
    resolver: zodResolver(fundSchema),
    defaultValues: { amount: 0, description: "" },
  })

  useEffect(() => {
    if (status !== "authenticated" || !allowed) return
    const controller = new AbortController()
    loadFundData(controller.signal).then(([additionsData, fundData]) => {
      if (!controller.signal.aborted) {
        setAdditions(additionsData)
        setFund(fundData)
        setLoadError("")
        setLoadingData(false)
      }
    }).catch((error) => { if (!controller.signal.aborted) { setLoadingData(false); setLoadError(error instanceof Error ? error.message : "No se pudo cargar el fondo") } })
    return () => controller.abort()
  }, [status, allowed, revision])

  const filtered = useMemo(() => {
    const lowerSearch = searchText.toLowerCase()
    return additions.filter((a) => {
      const dateStr = a.createdAt.slice(0, 10)
      if (dateFrom && dateStr < dateFrom) return false
      if (dateTo && dateStr > dateTo) return false
      if (lowerSearch) {
        const desc = (a.description || "").toLowerCase()
        const creator = (a.createdBy.name || a.createdBy.email || "").toLowerCase()
        if (!desc.includes(lowerSearch) && !creator.includes(lowerSearch)) return false
      }
      return true
    })
  }, [additions, dateFrom, dateTo, searchText])

  const visibleCount = page * PAGE_SIZE
  const visible = filtered.slice(0, visibleCount)
  const hasMore = visibleCount < filtered.length

  const resetFilters = () => {
    setDateFrom("")
    setDateTo("")
    setSearchText("")
    setPage(1)
  }

  async function onSubmitFund(data: FundFormData) {
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch("/api/fund-additions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })

      if (!res.ok) {
        const result = await res.json()
        setError(result.error || "Error al registrar el depósito")
        return
      }

      setSuccess("Depósito registrado correctamente")
      setFund((currentFund) => currentFund === null
        ? currentFund
        : Math.round((currentFund + data.amount) * 100) / 100)
      reset()
      const [addRes, fundRes] = await Promise.all([
        fetch("/api/fund-additions"),
        fetch("/api/fund", { cache: "no-store" }),
      ])
      if (addRes.ok) setAdditions(await addRes.json())
      if (fundRes.ok) setFund((await fundRes.json()).fund)
    } catch {
      setError("Error al conectar con el servidor")
    }
  }

  async function correctionSaved(result: FundCorrectionPreview) {
    setSelectedAddition(null)
    setFund(result.resultingFund)
    setSuccess(`Corrección registrada: ${toFixed(result.previousAmount)} € → ${toFixed(result.amount)} €. Diferencia: ${toFixed(result.difference)} €.`)
    setError(null)
    try {
      const [list, value] = await loadFundData()
      setAdditions(list); setFund(value); setLoadError("")
    } catch {
      setLoadError("La corrección se ha guardado, pero no se pudo actualizar la lista. Recarga antes de hacer otra corrección; no la repitas.")
    }
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-gray-500">Cargando...</p>
      </div>
    )
  }
  if (!allowed) return <p role="alert" className="ui-notice ui-notice-error">No tienes permiso para gestionar el fondo.</p>

  return (
    <div className="min-h-dvh">
      <AppHeader
        title="Fans Cashflow"
        subtitle="Gestión del Fondo"
      />

      <main className="app-container app-content">
        {error && (
          <div className="ui-notice ui-notice-error" role="alert">{error}</div>
        )}
        {success && (
          <div className="ui-notice ui-notice-success" role="status">{success}</div>
        )}

        <section className="ui-panel">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Depósito al Fondo</h2>
          <form onSubmit={handleSubmit(onSubmitFund)} className="grid grid-cols-1 gap-3 sm:flex sm:items-end sm:gap-4">
            <div className="flex items-center gap-2 rounded-md bg-blue-50 px-3 py-2 sm:hidden">
              <span className="text-xs text-gray-600">Fondo:</span>
              <span className="text-sm font-bold text-blue-700">
                {fund !== null ? `${toFixed(fund)} €` : "..."}
              </span>
            </div>
            <div>
              <label htmlFor="deposit-amount" className="block text-xs font-medium text-gray-600">Monto</label>
              <input
                id="deposit-amount"
                type="number"
                step="0.01"
                {...register("amount", { valueAsNumber: true })}
                className="mt-1 block w-full"
              />
              {errors.amount && (
                <p className="mt-1 text-xs text-red-500">{errors.amount.message}</p>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <label className="block text-xs font-medium text-gray-600">Descripción</label>
              <input
                type="text"
                {...register("description")}
                placeholder="Opcional..."
                className="mt-1 block w-full"
              />
            </div>
            <div className="hidden items-center gap-2 rounded-md bg-blue-50 px-3 py-2 sm:flex">
              <span className="text-xs text-gray-600">Fondo:</span>
              <span className="text-sm font-bold text-blue-700">
                {fund !== null ? `${toFixed(fund)} €` : "..."}
              </span>
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !!selectedAddition}
              className="ui-button ui-button-primary w-full sm:w-auto"
            >
              {isSubmitting ? "Guardando..." : "Depositar"}
            </button>
          </form>
        </section>

        {selectedAddition && <FundCorrectionPanel key={selectedAddition.id} addition={selectedAddition}
          onCancel={() => setSelectedAddition(null)} onSaved={(result) => void correctionSaved(result)} />}

        <section className="ui-panel">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Historial de Depósitos</h2>

          {/* Filters */}
          <div className="mb-4 rounded-md border border-gray-200 bg-gray-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
              <div className="min-w-0 sm:min-w-[140px]">
                <label className="block text-xs font-medium text-gray-600">Desde</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => { setDateFrom(e.target.value); setPage(1) }}
                  className="mt-1 block w-full"
                />
              </div>
              <div className="min-w-0 sm:min-w-[140px]">
                <label className="block text-xs font-medium text-gray-600">Hasta</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => { setDateTo(e.target.value); setPage(1) }}
                  className="mt-1 block w-full"
                />
              </div>
              <div className="min-w-0 sm:min-w-[180px]">
                <label className="block text-xs font-medium text-gray-600">Buscar</label>
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => { setSearchText(e.target.value); setPage(1) }}
                  placeholder="Descripción o persona..."
                  className="mt-1 block w-full"
                />
              </div>
              <button
                onClick={resetFilters}
                className="ui-button w-full sm:w-auto"
              >
                Limpiar
              </button>
            </div>
          </div>

          {loadError ? <div role="alert" className="ui-notice ui-notice-error">{loadError}
            <button type="button" className="ui-button" onClick={() => setRevision((value) => value + 1)}>Actualizar fondo e historial</button>
          </div> : loadingData ? (
            <p className="text-sm text-gray-500">Cargando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-500">
              {additions.length === 0 ? "No hay depósitos registrados." : "No hay depósitos que coincidan con los filtros."}
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-gray-500">Mostrando {visible.length} de {filtered.length} depósitos</p>
              <div className="space-y-2">
                {visible.map((addition) => (
                  <div key={addition.id} className="flex flex-col gap-2 rounded-md border border-gray-100 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        + {toFixed(addition.amount)} €
                      </p>
                      {!!addition.corrections?.length && <details className="mt-2 text-xs">
                        <summary className="cursor-pointer">Ver correcciones · original: {toFixed(addition.originalAmount)} €</summary>
                        <ul className="space-y-2 pt-2">{addition.corrections.map((correction) => <li key={correction.id}>
                          <p>{toFixed(correction.previousAmount)} € → {toFixed(correction.amount)} € · diferencia: {toFixed(correction.difference)} €</p>
                          <p className="break-words">{correction.reason}</p>
                          <p>{correction.createdBy.name || correction.createdBy.email} · {new Date(correction.createdAt).toLocaleString("es-ES")}</p>
                          <p>{correction.appliedShiftId ? "Incorporada al fondo de un turno" : "Pendiente de incorporar en la siguiente apertura"}</p>
                        </li>)}</ul>
                      </details>}
                      {addition.description && (
                        <p className="break-words text-xs text-gray-500 [overflow-wrap:anywhere]">{addition.description}</p>
                      )}
                    </div>
                    <div className="min-w-0 text-left sm:text-right">
                      <p className="break-words text-xs text-gray-500 [overflow-wrap:anywhere]">
                        {addition.createdBy.name || addition.createdBy.email}
                      </p>
                      <p className="text-xs text-gray-400">
                        {new Date(addition.createdAt).toLocaleDateString("es-ES")} {new Date(addition.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                      <button type="button" className="ui-button ui-button-small mt-2" disabled={isSubmitting || !!selectedAddition}
                        aria-label={`Corregir aportación de ${toFixed(addition.amount)} €`}
                        onClick={() => { setSelectedAddition(addition); setError(null); setSuccess(null) }}>Corregir aportación</button>
                    </div>
                  </div>
                ))}
              </div>
              {hasMore && (
                <button
                  onClick={() => setPage((p) => p + 1)}
                  className="ui-button mt-4 w-full"
                >
                  Mostrar más ({filtered.length - visibleCount} restantes)
                </button>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  )
}
