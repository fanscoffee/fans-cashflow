"use client"

import { useEffect, useState } from "react"
import { CurrentExpenseStatus, PaymentEntity, parseCurrentExpenseStatus, parsePaymentEntity, type DatabasePaymentEntity } from "@/lib/database-enums"
import { isEditableExpenseStatus } from "@/lib/current-expenses"
import { expenseReceiptLabel } from "@/lib/expense-receipts"
import type { CurrentExpense } from "@/types/shift"
import CurrentExpenseForm from "./current-expense-form"

interface TrackedExpense extends CurrentExpense {
  shift: { date: string; shift: string } | null
}

interface ExpensePage {
  expenses: TrackedExpense[]
  page: number
  pageSize: number
  total: number
}

function euros(value: number | string) {
  return `${Number(value || 0).toFixed(2)} €`
}

function statusClass(status: string) {
  const normalized = parseCurrentExpenseStatus(status)
  if (normalized === CurrentExpenseStatus.AUTHORIZED) return "bg-green-100 text-green-800"
  if (normalized === CurrentExpenseStatus.PENDING_AUTHORIZATION) return "bg-amber-100 text-amber-800"
  if (normalized === CurrentExpenseStatus.REJECTED || normalized === CurrentExpenseStatus.VOID) return "bg-red-100 text-red-800"
  if (normalized === CurrentExpenseStatus.PAID) return "bg-blue-100 text-blue-800"
  return "bg-gray-100 text-gray-700"
}

function statusLabel(status: string) {
  const normalized = parseCurrentExpenseStatus(status)
  if (normalized === CurrentExpenseStatus.DRAFT) return "Borrador"
  if (normalized === CurrentExpenseStatus.PENDING_AUTHORIZATION) return "Pendiente de autorización"
  if (normalized === CurrentExpenseStatus.AUTHORIZED) return "Autorizado"
  if (normalized === CurrentExpenseStatus.REJECTED) return "Rechazado"
  if (normalized === CurrentExpenseStatus.PAID) return "Pagado"
  if (normalized === CurrentExpenseStatus.CLOSED) return "Cerrado"
  if (normalized === CurrentExpenseStatus.VOID) return "Anulado"
  return status
}

function entityLabel(entity: string) {
  const normalized = parsePaymentEntity(entity)
  if (normalized === PaymentEntity.BAKERY) return "Obrador"
  if (normalized === PaymentEntity.COFFEE_SHOP) return "Cafetería"
  return entity
}

export default function CurrentExpensesTracking({ canAccess }: { canAccess: boolean }) {
  const [expensePage, setExpensePage] = useState<ExpensePage | null>(null)
  const [page, setPage] = useState(1)
  const [month, setMonth] = useState("")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [expensesRevision, setExpensesRevision] = useState(0)
  const [expenseForm, setExpenseForm] = useState<{ expense?: TrackedExpense } | null>(null)
  const [extraExpenseEntity, setExtraExpenseEntity] = useState<DatabasePaymentEntity>(PaymentEntity.COFFEE_SHOP)
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [listError, setListError] = useState("")
  const [success, setSuccess] = useState("")
  const searchQuery = search.trim()
  const searchPending = searchQuery !== debouncedSearch

  useEffect(() => {
    if (!searchPending) return
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery), 300)
    return () => window.clearTimeout(timer)
  }, [searchQuery, searchPending])

  useEffect(() => {
    if (!canAccess || searchPending) return
    const controller = new AbortController()
    const { signal } = controller

    async function loadExpenses() {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: "20" })
        if (month) params.set("month", month)
        if (debouncedSearch) params.set("search", debouncedSearch)
        const response = await fetch(`/api/pagos/gastos?${params}`, { signal })
        const data = await response.json()
        if (signal.aborted) return
        if (!response.ok) throw new Error(data.error || "Error al cargar gastos corrientes")
        setExpensePage(data)
        setListError("")
      } catch (reason) {
        if (signal.aborted) return
        setExpensePage(null)
        setListError(reason instanceof Error ? reason.message : "Error al cargar gastos corrientes")
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    void loadExpenses()
    return () => controller.abort()
  }, [canAccess, page, month, debouncedSearch, searchPending, expensesRevision])

  function changeMonth(value: string) {
    setMonth(value)
    setPage(1)
  }

  function openExpenseForm(expense?: TrackedExpense) {
    setExpenseForm({ expense })
    setError("")
    setSuccess("")
  }

  function expenseSaved({ entity }: { entity: DatabasePaymentEntity }) {
    setExpenseForm(null)
    if (expenseForm?.expense) {
      setSuccess("Gasto actualizado correctamente")
    } else {
      setExtraExpenseEntity(entity)
      setSuccess("Gasto extra registrado y enviado a autorización")
      setPage(1)
    }
    setExpensesRevision((revision) => revision + 1)
  }

  async function deleteExpense(expense: CurrentExpense) {
    if (!confirm(`¿Eliminar el gasto "${expense.concept}"? Se anulará y dejará de aparecer en el seguimiento.`)) return

    setDeletingId(expense.id)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`/api/pagos/gastos/${expense.id}`, { method: "DELETE" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo eliminar el gasto corriente")
      setSuccess("Gasto corriente eliminado correctamente")
      setExpensesRevision((revision) => revision + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo eliminar el gasto corriente")
    } finally {
      setDeletingId(null)
    }
  }

  if (!canAccess) return null

  const listLoading = loading || searchPending
  const expenses = expensePage?.expenses ?? []
  const totalPages = expensePage ? Math.ceil(expensePage.total / expensePage.pageSize) : 0

  return (
    <section className="rounded-lg border bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Seguimiento de gastos corrientes</h2>
          <p className="text-xs text-gray-500">Consulta y corrige gastos de turnos y gastos extra sin turno ni factura.</p>
        </div>
        <button type="button" onClick={() => openExpenseForm()} disabled={Boolean(expenseForm) || Boolean(deletingId)} className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">+ Gasto extra</button>
      </div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
        <input
          aria-label="Buscar gastos"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder="Buscar concepto, persona..."
          className="w-full min-w-0 rounded-md border px-3 py-2 text-sm text-gray-900 sm:w-56"
        />
        <label className="text-xs font-medium text-gray-600">
          Mes del gasto
          <input
            type="month"
            value={month}
            onChange={(event) => changeMonth(event.target.value)}
            placeholder="AAAA-MM"
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm text-gray-900 sm:w-auto"
          />
        </label>
        {month && (
          <button type="button" onClick={() => changeMonth("")} className="rounded-md border px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Quitar filtro de mes
          </button>
        )}
      </div>
      {error && <p className="mb-3 rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="mb-3 rounded-md bg-green-50 p-3 text-sm text-green-700">{success}</p>}
      {expenseForm && (
        <CurrentExpenseForm
          expense={expenseForm.expense}
          defaultEntity={extraExpenseEntity}
          onCancel={() => setExpenseForm(null)}
          onSaved={expenseSaved}
        />
      )}
      {listLoading ? (
        <p role="status" className="text-sm text-gray-500">Cargando gastos corrientes...</p>
      ) : listError ? (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{listError}</p>
      ) : expenses.length === 0 ? (
        <p className="text-sm text-gray-500">
          {month || searchQuery ? "No hay gastos corrientes que coincidan con los filtros." : "No hay gastos corrientes que mostrar."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[760px] text-left text-sm sm:min-w-0">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Entidad</th>
                <th className="px-3 py-2">Concepto</th>
                <th className="px-3 py-2">Categoría</th>
                <th className="px-3 py-2">Justificante</th>
                <th className="px-3 py-2">Importe</th>
                <th className="px-3 py-2">Solicitante</th>
                <th className="px-3 py-2">Turno</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">{new Date(expense.accrualDate).toLocaleDateString("es-ES", { timeZone: "UTC" })}</td>
                  <td className="px-3 py-2 text-gray-600">{entityLabel(expense.entity)}</td>
                  <td className="px-3 py-2 font-medium text-gray-900">{expense.concept}</td>
                  <td className="px-3 py-2 text-gray-600">{expense.category.code} · {expense.category.name}</td>
                  <td className="px-3 py-2 text-gray-600">{expenseReceiptLabel(expense.receipt)}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900">{euros(expense.amount)}</td>
                  <td className="px-3 py-2 text-gray-600">{expense.requester.name || expense.requester.email}</td>
                  <td className="px-3 py-2 text-gray-600">{expense.shift ? `${expense.shift.shift} · ${new Date(expense.shift.date).toLocaleDateString("es-ES")}` : "Sin turno"}</td>
                  <td className="px-3 py-2"><span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(expense.status)}`}>{statusLabel(expense.status)}</span></td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      {isEditableExpenseStatus(expense.status) && !expense.applications?.length && (
                        <button
                          type="button"
                          aria-label={`Editar gasto: ${expense.concept}`}
                          onClick={() => openExpenseForm(expense)}
                          disabled={Boolean(expenseForm) || Boolean(deletingId)}
                          className="rounded-md border border-blue-200 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                        >
                          Editar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteExpense(expense)}
                        disabled={Boolean(expenseForm) || Boolean(deletingId)}
                        className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingId === expense.id ? "Eliminando..." : "Eliminar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {expensePage && totalPages > 1 && (
        <nav aria-label="Paginación de gastos" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
          <button
            type="button"
            disabled={listLoading || expensePage.page <= 1}
            onClick={() => setPage(expensePage.page - 1)}
            className="rounded-md border px-3 py-2 disabled:opacity-40"
          >
            Anterior
          </button>
          <span aria-live="polite">Página {expensePage.page} de {totalPages}</span>
          <button
            type="button"
            disabled={listLoading || expensePage.page >= totalPages}
            onClick={() => setPage(expensePage.page + 1)}
            className="rounded-md border px-3 py-2 disabled:opacity-40"
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  )
}
