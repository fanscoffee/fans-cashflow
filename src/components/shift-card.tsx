"use client"

import { useState } from "react"
import type { CurrentExpense, Shift } from "@/types/shift"
import { toN } from "@/lib/money"
import { calculateFundFinal, calculateTotalExpenses } from "@/lib/fund"
import ShiftCloseModal, { type ShiftCloseFormData } from "@/components/shift-close-modal"
import { CurrentExpenseStatus, parseCurrentExpenseStatus, UserRole } from "@/lib/database-enums"
import { hasAnyRole, isRole } from "@/lib/roles"
import { isEditableExpenseStatus } from "@/lib/current-expenses"
import CurrentExpenseForm from "@/components/inventory/current-expense-form"
import { ShiftOperationsPanel } from "@/components/inventory/shift-operations-panel"

interface ShiftCardProps {
  shift: Shift
  userId?: string
  userRole?: string
  onSave: (shiftId: string, values: { cash: number; caixaBankAmount: number; santanderAmount: number; closingFund: number }) => Promise<void>
  onClose: (shiftId: string, data: ShiftCloseFormData) => Promise<boolean | string>
  onReopen: (shiftId: string) => Promise<void>
  canReopen?: boolean
  closingShift: string | null
  onRefresh: () => Promise<void>
}

export function ShiftCard({ shift, userId, userRole, onSave, onClose, onReopen, canReopen = true, closingShift, onRefresh }: ShiftCardProps) {
  const isOpen = shift.status === "ABIERTO"
  const canManageExpenses = hasAnyRole(userRole, [UserRole.ADMIN, UserRole.PARTNER])
  const canEditShift = canManageExpenses || isOpen

  const [isEditing, setIsEditing] = useState(false)
  const [editValues, setEditValues] = useState({ cash: "0", caixaBankAmount: "0", santanderAmount: "0" })
  const [editingExpense, setEditingExpense] = useState<string | null>(null)
  const [editExpenseValues, setEditExpenseValues] = useState<{ supplier: string; amount: number }>({ supplier: "", amount: 0 })
  const [currentExpenseForm, setCurrentExpenseForm] = useState<{ expense?: CurrentExpense } | null>(null)
  const [lastExpenseSelection, setLastExpenseSelection] = useState({ categoryId: "", creditorId: "" })
  const [currentExpenseSuccess, setCurrentExpenseSuccess] = useState("")
  const [openMobileMenu, setOpenMobileMenu] = useState(false)
  const [showCloseModal, setShowCloseModal] = useState(false)
  const [closeError, setCloseError] = useState("")

  const cash = isEditing ? Number(editValues.cash) || 0 : toN(shift.cash)
  const caixaBankAmount = isEditing ? Number(editValues.caixaBankAmount) || 0 : toN(shift.caixaBankAmount)
  const santanderAmount = isEditing ? Number(editValues.santanderAmount) || 0 : toN(shift.santanderAmount)
  const openingFund = toN(shift.openingFund)
  const currentExpenses = shift.currentExpenses || []
  const totalExpenses = calculateTotalExpenses(shift.expenses, currentExpenses)
  const closingFund = calculateFundFinal(openingFund, shift.expenses, currentExpenses)

  function startEditing() {
    setIsEditing(true)
    setEditValues({ cash: String(cash), caixaBankAmount: String(caixaBankAmount), santanderAmount: String(santanderAmount) })
  }

  function cancelEditing() {
    setIsEditing(false)
  }

  function saveEditing() {
    onSave(shift.id, {
      cash: parseFloat(editValues.cash) || 0,
      caixaBankAmount: parseFloat(editValues.caixaBankAmount) || 0,
      santanderAmount: parseFloat(editValues.santanderAmount) || 0,
      closingFund: calculateFundFinal(openingFund, shift.expenses, currentExpenses),
    })
    setIsEditing(false)
  }

  async function submitClose(data: ShiftCloseFormData) {
    setCloseError("")
    const result = await onClose(shift.id, data)
    if (result === true) setShowCloseModal(false)
    else setCloseError(typeof result === "string" ? result : "No se pudo cerrar el turno")
  }

  async function handleEditExpense(expenseId: string) {
    await fetch(`/api/shifts/${shift.id}/expenses`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expenseId, supplier: editExpenseValues.supplier, amount: editExpenseValues.amount }),
    })
    setEditingExpense(null)
    await onRefresh()
  }

  async function handleDeleteExpense(expenseId: string) {
    await fetch(`/api/shifts/${shift.id}/expenses`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expenseId }),
    })
    await onRefresh()
  }

  function openCurrentExpenseForm(expense?: CurrentExpense) {
    setCurrentExpenseForm({ expense })
    setCurrentExpenseSuccess("")
  }

  async function currentExpenseSaved({ categoryId, creditorId }: { categoryId: string; creditorId: string }) {
    if (!currentExpenseForm?.expense) setLastExpenseSelection({ categoryId, creditorId })
    setCurrentExpenseSuccess(currentExpenseForm?.expense
      ? "Gasto actualizado correctamente"
      : "Gasto guardado correctamente y enviado a autorización")
    setCurrentExpenseForm(null)
    await onRefresh()
  }

  return (
    <div className={`rounded-md border p-3 sm:p-4 ${isOpen ? "border-amber-300 bg-amber-50" : "border-gray-200"}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="font-medium text-gray-900">
            {new Date(shift.date).toLocaleDateString("es-ES")} — {shift.shift}
          </p>
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${isOpen ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"}`}>
            {isOpen ? "Abierto" : "Cerrado"}
          </span>
          {shift.createdBy && (
            <span className="break-words text-xs text-gray-500 [overflow-wrap:anywhere]">
              — {shift.createdBy.name || shift.createdBy.email}
            </span>
          )}
        </div>
        <div className="relative flex w-full justify-end gap-2 sm:w-auto">
            {/* Desktop buttons */}
            <div className="hidden gap-2 sm:flex">
              {canEditShift && !isEditing && (
                <button onClick={startEditing} className="rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200">Editar</button>
              )}
              {canEditShift && isEditing && (
                <>
                  <button onClick={saveEditing} className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700">Guardar</button>
                  <button onClick={cancelEditing} className="rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200">Cancelar</button>
                </>
              )}
              {isOpen && (
                <>
                  <button type="button" onClick={() => openCurrentExpenseForm()} disabled={Boolean(currentExpenseForm)} className="rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50">+ Gasto corriente</button>
                  <button onClick={() => { setCloseError(""); setShowCloseModal(true) }} disabled={closingShift === shift.id} className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50">
                    {closingShift === shift.id ? "Cerrando..." : "Cerrar Turno"}
                  </button>
                </>
              )}
              {!isOpen && canReopen && isRole(userRole, UserRole.PARTNER) && (
                <button onClick={() => onReopen(shift.id)} className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-600">Reabrir</button>
              )}
            </div>

            {/* Mobile hamburger */}
            <button
              onClick={() => setOpenMobileMenu(!openMobileMenu)}
              className="min-h-11 min-w-11 rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 sm:hidden"
              aria-label="Acciones del turno"
              aria-expanded={openMobileMenu}
            >
              ☰
            </button>

            {/* Mobile dropdown */}
            {openMobileMenu && (
              <>
                <div className="fixed inset-0 z-40 sm:hidden" onClick={() => setOpenMobileMenu(false)} />
                <div className="absolute right-0 top-full z-50 mt-1 max-h-[calc(100dvh-5rem)] w-48 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg sm:hidden">
                  {canEditShift && !isEditing && (
                    <button onClick={() => { startEditing(); setOpenMobileMenu(false) }} className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">Editar</button>
                  )}
                  {canEditShift && isEditing && (
                    <>
                      <button onClick={() => { saveEditing(); setOpenMobileMenu(false) }} className="block w-full px-4 py-2 text-left text-sm text-green-700 hover:bg-green-50">Guardar</button>
                      <button onClick={() => { cancelEditing(); setOpenMobileMenu(false) }} className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">Cancelar</button>
                    </>
                  )}
                  {isOpen && (
                    <>
                       <button type="button" onClick={() => { openCurrentExpenseForm(); setOpenMobileMenu(false) }} disabled={Boolean(currentExpenseForm)} className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">+ Gasto corriente</button>
                       <button onClick={() => { setCloseError(""); setShowCloseModal(true); setOpenMobileMenu(false) }} disabled={closingShift === shift.id} className="block w-full px-4 py-2 text-left text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
                        {closingShift === shift.id ? "Cerrando..." : "Cerrar Turno"}
                      </button>
                    </>
                  )}
                  {!isOpen && canReopen && isRole(userRole, UserRole.PARTNER) && (
                    <button onClick={() => { onReopen(shift.id); setOpenMobileMenu(false) }} className="block w-full px-4 py-2 text-left text-sm text-amber-700 hover:bg-amber-50">Reabrir</button>
                  )}
                </div>
              </>
            )}
          </div>
       </div>

      {currentExpenseSuccess && (
        <div role="status" aria-live="polite" className="mt-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm font-medium text-green-800">
          {currentExpenseSuccess}
        </div>
      )}

       <div className="mt-3 grid grid-cols-1 gap-2 text-sm min-[360px]:grid-cols-2 md:grid-cols-3">
        <div>
          <span className="text-gray-500">F. Inicial:</span>{" "}
          <span className="font-medium text-gray-900">{openingFund.toFixed(2)}</span>
        </div>
        {isEditing ? (
          <>
            <div>
              <label className="text-gray-500">Efectivo:</label>
              <input
                type="number"
                step="0.01"
                value={editValues.cash}
                onChange={(e) => setEditValues({ ...editValues, cash: e.target.value })}
                className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-gray-500">Caixa:</label>
              <input
                type="number"
                step="0.01"
                value={editValues.caixaBankAmount}
                onChange={(e) => setEditValues({ ...editValues, caixaBankAmount: e.target.value })}
                className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-gray-500">Santander:</label>
              <input
                type="number"
                step="0.01"
                value={editValues.santanderAmount}
                onChange={(e) => setEditValues({ ...editValues, santanderAmount: e.target.value })}
                className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="text-gray-500">Efectivo:</span>{" "}
              <span className="font-medium text-gray-900">{cash.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-gray-500">Caixa:</span>{" "}
              <span className="font-medium text-gray-900">{caixaBankAmount.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-gray-500">Santander:</span>{" "}
              <span className="font-medium text-gray-900">{santanderAmount.toFixed(2)}</span>
            </div>
          </>
        )}
        <div>
          <span className="text-gray-500">Gastos:</span>{" "}
          <span className="font-medium text-gray-900">{totalExpenses.toFixed(2)}</span>
        </div>
        <div className="col-span-2 md:col-span-3">
          <span className="text-gray-500">F. Final:</span>{" "}
          <span className={`font-bold ${closingFund >= 0 ? "text-green-700" : "text-red-700"}`}>{closingFund.toFixed(2)}</span>
        </div>
      </div>

      {shift.shiftClose ? (
        <div className="mt-3 break-words rounded-md border border-green-100 bg-green-50 p-2 text-xs text-green-800 [overflow-wrap:anywhere]">
           Cierre {shift.shiftClose.cashCloseNumber} · ventas netas {toN(shift.shiftClose.netSales).toFixed(2)} €
        </div>
      ) : !isOpen ? (
        <div className="mt-3 rounded-md border border-amber-100 bg-amber-50 p-2 text-xs text-amber-800">
          Turno histórico sin ticket de cierre registrado.
        </div>
      ) : null}

      <ShiftOperationsPanel
        shiftId={shift.id}
        isOpen={isOpen}
        userRole={userRole}
        onChanged={onRefresh}
      />

      {shift.expenses.length > 0 && (
        <div className="mt-3 border-t pt-3">
          <p className="mb-2 text-xs font-medium text-gray-700">Gastos:</p>
          <div className="space-y-1">
            {shift.expenses.map((expense) => (
              <div key={expense.id} className="flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                {editingExpense === expense.id ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={editExpenseValues.supplier}
                      onChange={(e) => setEditExpenseValues({ ...editExpenseValues, supplier: e.target.value })}
                      className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={editExpenseValues.amount}
                      onChange={(e) => setEditExpenseValues({ ...editExpenseValues, amount: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900 sm:w-20"
                    />
                    <button onClick={() => handleEditExpense(expense.id)} className="rounded bg-green-600 px-2 py-1 text-xs text-white hover:bg-green-700">OK</button>
                    <button onClick={() => setEditingExpense(null)} className="rounded bg-gray-200 px-2 py-1 text-xs text-gray-700 hover:bg-gray-300">X</button>
                  </div>
                ) : (
                  <>
                     <span className="min-w-0 break-words text-gray-600 [overflow-wrap:anywhere]">{expense.supplier}</span>
                     <div className="flex shrink-0 items-center gap-2">
                      <span className="font-medium text-gray-900">{toN(expense.amount).toFixed(2)}</span>
                      {canManageExpenses && (
                        <div className="flex gap-1">
                          <button
                            onClick={() => { setEditingExpense(expense.id); setEditExpenseValues({ supplier: expense.supplier, amount: toN(expense.amount) }) }}
                            className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] text-gray-600 hover:bg-gray-300"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(expense.id)}
                            className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] text-red-600 hover:bg-red-200"
                          >
                            X
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {currentExpenses.length > 0 && (
        <div className="mt-3 border-t pt-3">
          <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-gray-700">Gastos corrientes</p>
            <span className="text-xs text-gray-500">Incluidos en el fondo del turno</span>
          </div>
          <div className="space-y-1">
            {currentExpenses.map((expense) => (
              <div key={expense.id} className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium text-gray-900 [overflow-wrap:anywhere]">{expense.concept}</p>
                  <p className="break-words text-gray-500 [overflow-wrap:anywhere]">{expense.category.code} · {parseCurrentExpenseStatus(expense.status) === CurrentExpenseStatus.PENDING_AUTHORIZATION ? "Pendiente de autorización" : expense.status} · {expense.requester.name || expense.requester.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                  <span className="whitespace-nowrap font-medium text-gray-900">{toN(expense.amount).toFixed(2)}</span>
                  {isEditableExpenseStatus(expense.status) && !expense.applications?.length &&
                    (canManageExpenses || (isOpen && userId === expense.requesterId && isRole(userRole, UserRole.EMPLOYEE))) && (
                      <button
                        type="button"
                        aria-label={`Editar gasto: ${expense.concept}`}
                        onClick={() => openCurrentExpenseForm(expense)}
                        disabled={Boolean(currentExpenseForm)}
                        className="rounded-md border border-blue-200 px-2 py-1 font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                      >
                        Editar
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {currentExpenseForm && (isOpen || (canManageExpenses && currentExpenseForm.expense)) && (
        <CurrentExpenseForm
          expense={currentExpenseForm.expense}
          shiftId={shift.id}
          defaultSelection={currentExpenseForm.expense ? undefined : lastExpenseSelection}
          onCancel={() => setCurrentExpenseForm(null)}
          onSaved={currentExpenseSaved}
        />
      )}
      {showCloseModal && (
        <ShiftCloseModal
          shift={shift}
          initialClose={shift.shiftClose}
          requirePhoto={!shift.shiftClose}
          onCancel={() => setShowCloseModal(false)}
          onSubmit={submitClose}
          submitError={closeError}
          saving={closingShift === shift.id}
        />
      )}
    </div>
  )
}
