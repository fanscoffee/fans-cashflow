"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { CreditorType, CurrentExpenseStatus, ExpenseReceiptType, PaymentEntity, parseCurrentExpenseStatus, parseExpenseReceiptType, parsePaymentEntity, type DatabaseExpenseReceiptType, type DatabasePaymentEntity } from "@/lib/database-enums"
import { expenseRequiresCreditor } from "@/lib/current-expenses"
import { expenseReceiptLabel } from "@/lib/expense-receipts"
import type { CurrentExpense } from "@/types/shift"

interface ExpenseOptions {
  categories: { id: string; code: string; name: string }[]
  creditors: { id: string; name: string; type: string }[]
}

interface ExpenseSelection {
  categoryId: string
  creditorId: string
}

interface CurrentExpenseFormProps {
  expense?: CurrentExpense
  shiftId?: string
  defaultEntity?: DatabasePaymentEntity
  defaultSelection?: ExpenseSelection
  onCancel: () => void
  onSaved: (values: ExpenseSelection & { entity: DatabasePaymentEntity }) => void | Promise<void>
}

const receiptTypes: readonly DatabaseExpenseReceiptType[] = [
  ExpenseReceiptType.NO_RECEIPT,
  ExpenseReceiptType.RECEIPT,
  ExpenseReceiptType.TICKET,
  ExpenseReceiptType.CONTRACT,
  ExpenseReceiptType.INTERNAL_VOUCHER,
]
const inputClass = "mt-1 w-full rounded-md border bg-white px-2 py-2 text-sm text-gray-900"

function expenseValues(expense: CurrentExpense | undefined, defaultEntity: DatabasePaymentEntity, defaultSelection?: ExpenseSelection) {
  return {
    entity: parsePaymentEntity(expense?.entity) ?? defaultEntity,
    categoryId: expense?.categoryId ?? defaultSelection?.categoryId ?? "",
    creditorId: expense?.creditorId ?? defaultSelection?.creditorId ?? "",
    concept: expense?.concept ?? "",
    accrualDate: expense?.accrualDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    amount: expense ? String(expense.amount) : "",
    receipt: parseExpenseReceiptType(expense?.receipt) ?? ExpenseReceiptType.NO_RECEIPT,
  }
}

export default function CurrentExpenseForm({
  expense, shiftId, defaultEntity = PaymentEntity.COFFEE_SHOP, defaultSelection, onCancel, onSaved,
}: CurrentExpenseFormProps) {
  const [initialValues] = useState(() => expenseValues(expense, defaultEntity, defaultSelection))
  const [values, setValues] = useState(initialValues)
  const [options, setOptions] = useState<ExpenseOptions | null>(null)
  const [optionsError, setOptionsError] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)

  const { entity } = values
  const isShiftExpense = Boolean(shiftId || expense?.shiftId)
  const isShiftRegistration = Boolean(shiftId && !expense)
  const optionsUrl = shiftId ? `/api/shifts/${shiftId}/gastos` : `/api/pagos/configuracion?entity=${entity}`

  useEffect(() => {
    if (expense) titleRef.current?.focus()
  }, [expense])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function loadOptions() {
      try {
        const response = await fetch(optionsUrl, { signal })
        const result = await response.json()
        if (signal.aborted) return
        if (!response.ok) throw new Error(result.error || "No se pudieron cargar las opciones del gasto")
        const categories = (result.categories ?? []) as ExpenseOptions["categories"]
        const creditors = ((result.creditors ?? []) as ExpenseOptions["creditors"])
          .filter((creditor) => creditor.type !== CreditorType.MERCHANDISE_SUPPLIER)
        setOptions({ categories, creditors })
        if (isShiftRegistration) {
          const defaultCategory = categories.find((category) => category.code === "PER") ?? categories[0]
          setValues((current) => ({
            ...current,
            categoryId: categories.some((category) => category.id === current.categoryId) ? current.categoryId : defaultCategory?.id ?? "",
            creditorId: creditors.some((creditor) => creditor.id === current.creditorId) ? current.creditorId : "",
          }))
        }
      } catch (reason) {
        if (!signal.aborted) {
          setOptionsError(reason instanceof Error ? reason.message : "No se pudieron cargar las opciones del gasto")
        }
      }
    }

    void loadOptions()
    return () => controller.abort()
  }, [optionsUrl, isShiftRegistration])

  const categories = options?.categories ?? []
  const creditors = options?.creditors ?? []
  const currentCategory = expense && { id: expense.categoryId, ...expense.category }
  const showCurrentCategory = currentCategory && !categories.some((category) => category.id === currentCategory.id)
  const showCurrentCreditor = expense?.creditorId && !creditors.some((creditor) => creditor.id === expense.creditorId)
  const selectedCategory = categories.find((category) => category.id === values.categoryId) ??
    (currentCategory?.id === values.categoryId ? currentCategory : undefined)
  const classificationChanged = !expense || entity !== initialValues.entity || values.categoryId !== initialValues.categoryId ||
    values.creditorId !== initialValues.creditorId || values.receipt !== initialValues.receipt
  const creditorRequired = !isShiftExpense && classificationChanged && selectedCategory && expenseRequiresCreditor(selectedCategory.code, values.receipt)
  const loading = options === null && !optionsError

  function changeEntity(entity: DatabasePaymentEntity) {
    setOptions(null)
    setOptionsError("")
    setValues((current) => ({ ...current, entity, categoryId: expense ? current.categoryId : "", creditorId: "" }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")

    const { creditorId, amount, entity, receipt, ...details } = values
    const data = {
      ...details,
      accrualDate: isShiftRegistration ? new Date().toISOString().slice(0, 10) : details.accrualDate,
      amount: Number(amount),
      creditorId,
      ...(!isShiftExpense && { entity, receipt }),
    }

    let url = "/api/pagos/gastos"
    let body: Record<string, unknown> = { ...data, creditorId: creditorId || undefined }
    if (expense) {
      url = `${url}/${expense.id}`
      const original = { ...initialValues, amount: Number(initialValues.amount) }
      const changes = Object.entries(data).filter(([key, value]) => value !== original[key as keyof typeof original])
      if (changes.length === 0) {
        onCancel()
        return
      }
      body = Object.fromEntries(changes)
      if (body.creditorId === "") body.creditorId = null
      body.updatedAt = expense.updatedAt
    } else if (shiftId) {
      url = `/api/shifts/${shiftId}/gastos`
    }

    setSaving(true)
    try {
      const response = await fetch(url, {
        method: expense ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo guardar el gasto")
      await onSaved(values)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar el gasto")
    } finally {
      setSaving(false)
    }
  }

  const expenseStatus = parseCurrentExpenseStatus(expense?.status)

  return (
    <form onSubmit={submit} className="my-4 rounded-md border border-blue-200 bg-blue-50 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 ref={titleRef} tabIndex={-1} className="font-semibold text-blue-950">
            {expense ? `Editar gasto: ${expense.concept}` : isShiftRegistration ? "Registrar gasto de turno" : "Registrar gasto extra"}
          </h3>
          {!expense && <p className="text-xs text-blue-800">
            {isShiftRegistration
              ? "Se registra en Cafetería, sin justificante, y queda pendiente de autorización."
              : "Se registra sin turno ni factura y queda pendiente de autorización."}
          </p>}
          {expenseStatus === CurrentExpenseStatus.AUTHORIZED && (
            <p className="text-xs text-blue-800">Al guardar cambios, el gasto volverá a quedar pendiente de autorización.</p>
          )}
        </div>
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-md border border-blue-200 bg-white px-3 py-1.5 text-xs text-gray-700 disabled:opacity-50">
          Cancelar
        </button>
      </div>
      {optionsError && <p role="alert" className="mb-3 text-sm text-red-700">{optionsError}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {loading && <p role="status" className="mb-3 text-sm text-blue-800">Cargando categorías y acreedores...</p>}
      <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {!isShiftExpense && <label className="text-xs text-gray-700">
          Entidad
          <select value={entity} onChange={(event) => changeEntity(event.target.value as DatabasePaymentEntity)} className={inputClass}>
            <option value={PaymentEntity.COFFEE_SHOP}>Cafetería</option>
            <option value={PaymentEntity.BAKERY}>Obrador</option>
          </select>
        </label>}
        {!isShiftRegistration && <label className="text-xs text-gray-700">
          Fecha
          <input type="date" value={values.accrualDate} onChange={(event) => setValues((current) => ({ ...current, accrualDate: event.target.value }))} className={inputClass} required />
        </label>}
        <label className="text-xs text-gray-700">
          Categoría
          <select value={values.categoryId} onChange={(event) => setValues((current) => ({ ...current, categoryId: event.target.value }))} className={inputClass} required>
            <option value="">Seleccionar categoría...</option>
            {showCurrentCategory && <option value={currentCategory.id}>{currentCategory.code} · {currentCategory.name} (actual)</option>}
            {categories.map((category) => <option key={category.id} value={category.id}>{category.code} · {category.name}</option>)}
          </select>
        </label>
        {!isShiftExpense && <label className="text-xs text-gray-700">
          Justificante
          <select value={values.receipt} onChange={(event) => setValues((current) => ({ ...current, receipt: event.target.value as DatabaseExpenseReceiptType }))} className={inputClass}>
            {initialValues.receipt === ExpenseReceiptType.INVOICE && <option value={ExpenseReceiptType.INVOICE}>Factura</option>}
            {receiptTypes.map((receipt) => <option key={receipt} value={receipt}>{expenseReceiptLabel(receipt)}</option>)}
          </select>
        </label>}
        <label className="text-xs text-gray-700">
          Acreedor {creditorRequired ? <span className="text-red-600">*</span> : <span className="text-gray-500">(opcional)</span>}
          <select value={values.creditorId} onChange={(event) => setValues((current) => ({ ...current, creditorId: event.target.value }))} className={inputClass} required={Boolean(creditorRequired)}>
            <option value="">Sin acreedor</option>
            {showCurrentCreditor && <option value={expense.creditorId ?? ""}>{expense.creditor?.name ?? "Acreedor"} (actual)</option>}
            {creditors.map((creditor) => <option key={creditor.id} value={creditor.id}>{creditor.name}{isShiftRegistration ? ` · ${creditor.type}` : ""}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-700">
          Importe
          <input type="number" min="0.01" step="0.01" value={values.amount} onChange={(event) => setValues((current) => ({ ...current, amount: event.target.value }))} className={inputClass} required />
        </label>
        <label className="text-xs text-gray-700 sm:col-span-2 lg:col-span-3">
          Concepto
          <input
            value={values.concept}
            onChange={(event) => setValues((current) => ({ ...current, concept: event.target.value }))}
            placeholder={isShiftExpense ? "Ej.: Horas extras de Juan" : "Ej.: Compra urgente de material de limpieza"}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            data-preserve-input="true"
            spellCheck={false}
            className={inputClass}
            minLength={2}
            maxLength={120}
            required
          />
        </label>
        <div className="sm:col-span-2 lg:col-span-3">
          <button type="submit" disabled={saving || loading || !values.categoryId} className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50">
            {saving ? "Guardando..." : expense ? "Guardar cambios" : isShiftRegistration ? "Guardar gasto" : "Guardar gasto extra"}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
