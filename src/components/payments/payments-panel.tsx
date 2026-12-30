"use client"

import { useEffect, useMemo, useState, type FormEvent } from "react"
import { PaymentEntity, PaymentMethodType, parsePaymentEntity, parsePaymentMethodType } from "@/lib/database-enums"
import { isRegisteredExpenseStatus } from "@/lib/current-expenses"

type Entity = "BAKERY" | "COFFEE_SHOP"

function entityLabel(entity: string) {
  const normalized = parsePaymentEntity(entity)
  if (normalized === PaymentEntity.BAKERY) return "Obrador"
  if (normalized === PaymentEntity.COFFEE_SHOP) return "Cafetería"
  return entity
}

function paymentMethodLabel(type: string) {
  const normalized = parsePaymentMethodType(type)
  if (normalized === PaymentMethodType.BANK_TRANSFER || normalized === PaymentMethodType.DIRECT_DEBIT) return "Banco"
  if (normalized === PaymentMethodType.CASH) return "Efectivo"
  if (normalized === PaymentMethodType.CARD) return "Tarjeta"
  if (normalized === PaymentMethodType.CHECK) return "Cheque"
  if (normalized === PaymentMethodType.MOBILE_PAYMENT) return "Pago móvil"
  return type
}

interface Config {
  categories: Array<{ id: string; code: string; name: string }>
  creditors: Array<{ id: string; code: string; name: string; type: string; defaultEntity: Entity | null }>
  accounts: Array<{ id: string; type: string; entity: Entity; description: string; theoreticalBalance: string | number; fixedFloat: string | number | null }>
  paymentMethods: Array<{ id: string; type: string; transactionLimit: string | number | null }>
}

interface DocumentItem {
  id: string
  number?: string
  entity: Entity
  creditorId: string | null
  creditor: { id: string; name: string } | null
  confirmedAmount?: string | number | null
  amount?: string | number
  withheldAmount?: string | number | null
  dueDate?: string | null
  accrualDate?: string
  concept?: string
  status?: string
  updatedAt?: string
  workflowStatus?: string
  applications: Array<{ appliedAmount: string | number }>
  category?: { code: string; name: string }
  requester?: { id: string; name: string | null; email: string } | null
}

interface Dashboard {
  invoices: DocumentItem[]
  expenses: DocumentItem[]
  payments: Array<{ id: string; number: number; totalAmount: string | number; status: string; creditor: { name: string }; fundsAccount: { description: string }; paymentMethod: { type: string } }>
  cashAccounts: Config["accounts"]
  methods: Config["paymentMethods"]
}

interface SelectedDocument {
  destinationType: "INVOICE" | "EXPENSE"
  id: string
  entity: Entity
  creditorId: string
  creditorName: string
  pending: number
  label: string
}

function amount(value: string | number | null | undefined) {
  return Number(value || 0)
}

function euros(value: string | number | null | undefined) {
  return `${amount(value).toFixed(2)} €`
}

function pending(document: DocumentItem) {
  const total = amount(document.confirmedAmount ?? document.amount)
  const applied = document.applications.reduce((sum, application) => sum + amount(application.appliedAmount), 0)
  return Math.max(0, total - applied)
}

export default function PaymentsPanel() {
  const [entity, setEntity] = useState<Entity>("BAKERY")
  const [config, setConfig] = useState<Config | null>(null)
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [selected, setSelected] = useState<SelectedDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [payment, setPayment] = useState({ methodId: "", accountId: "", date: new Date().toISOString().slice(0, 10), amount: "" })

  async function load() {
    setLoading(true)
    setError("")
    try {
      const [configResponse, dashboardResponse] = await Promise.all([
        fetch(`/api/pagos/configuracion?entity=${entity}`),
        fetch(`/api/pagos?entity=${entity}`),
      ])
      const [nextConfig, nextDashboard] = await Promise.all([configResponse.json(), dashboardResponse.json()])
      if (!configResponse.ok) throw new Error(nextConfig.error || "No se pudo cargar la configuración")
      if (!dashboardResponse.ok) throw new Error(nextDashboard.error || "No se pudo cargar pagos")
      setConfig(nextConfig)
      setDashboard(nextDashboard)
      setPayment((current) => ({ ...current, methodId: current.methodId || nextConfig.paymentMethods[0]?.id || "", accountId: current.accountId || nextConfig.accounts[0]?.id || "" }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Error al cargar el módulo")
    } finally {
      setLoading(false)
    }
  }

  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => { void load() }, [entity])
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  const invoiceDocuments = useMemo(() => (dashboard?.invoices || []).map((invoice) => ({
    destinationType: "INVOICE" as const,
    id: invoice.id,
    entity: invoice.entity,
    creditorId: invoice.creditorId || "",
    creditorName: invoice.creditor?.name || "Sin acreedor",
    pending: pending(invoice),
    label: `Factura ${invoice.number || invoice.id}`,
  })).filter((item) => item.creditorId && item.pending > 0), [dashboard])

  const expenseDocuments = useMemo(() => (dashboard?.expenses || [])
    .filter((expenseItem) => isRegisteredExpenseStatus(expenseItem.status || ""))
    .map((expenseItem) => ({
    destinationType: "EXPENSE" as const,
    id: expenseItem.id,
    entity: expenseItem.entity,
    creditorId: expenseItem.creditorId || "",
    creditorName: expenseItem.creditor?.name || "Sin acreedor",
    pending: pending(expenseItem),
    label: expenseItem.concept || `Gasto ${expenseItem.id}`,
  })).filter((item) => item.creditorId && item.pending > 0), [dashboard])

  const availableAccounts = (config?.accounts || []).filter((account) => account.entity === entity)

  function selectDocument(document: SelectedDocument) {
    setSelected(document)
    setPayment((current) => ({ ...current, amount: document.pending.toFixed(2), accountId: availableAccounts[0]?.id || current.accountId }))
    setError("")
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setSaving(true); setError(""); setSuccess("")
    try {
      const response = await fetch("/api/pagos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: entity, paymentDate: payment.date, paymentMethodId: payment.methodId, fundsAccountId: payment.accountId, creditorId: selected.creditorId, applications: [{ destinationType: selected.destinationType, destinationId: selected.id, appliedAmount: Number(payment.amount) }] }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo registrar el pago")
      setSuccess(`Pago ${entityLabel(entity)}-${result.number} registrado correctamente`)
      setSelected(null)
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo registrar el pago")
    } finally { setSaving(false) }
  }

  if (loading && !dashboard) return <div className="ui-panel text-sm text-gray-500">Cargando módulo de pagos...</div>

  return (
    <div className="payments-panel min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">Salidas documentadas y conciliables. Los gastos corrientes no requieren autorización.</p>
          <p className="text-xs text-gray-400">El pago mantiene los controles de importe, cuenta y periodo contable.</p>
        </div>
        <label className="flex items-center justify-between gap-2 text-sm text-gray-600">
          Entidad
          <select value={entity} onChange={(event) => setEntity(event.target.value as Entity)}>
            <option value={PaymentEntity.BAKERY}>Obrador</option>
            <option value={PaymentEntity.COFFEE_SHOP}>Cafetería</option>
          </select>
        </label>
      </div>

      {error && <div role="alert" className="ui-notice ui-notice-error">{error}</div>}
      {success && <div role="status" className="ui-notice ui-notice-success">{success}</div>}

      {(!config || config.accounts.length === 0 || config.paymentMethods.length === 0) && <div className="ui-notice ui-notice-warning"><strong>Configuración pendiente.</strong> Antes del primer pago debe existir al menos una cuenta de fondos activa y un medio de pago. Los endpoints de configuración están disponibles para administración.</div>}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="ui-card p-4"><p className="text-sm text-gray-600">Facturas pagables</p><p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{invoiceDocuments.length}</p></div>
        <div className="ui-card p-4"><p className="text-sm text-gray-600">Gastos pendientes de pago</p><p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{expenseDocuments.length}</p></div>
        <div className="ui-card p-4"><p className="text-sm text-gray-600">Pagos recientes</p><p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{dashboard?.payments.length || 0}</p></div>
      </section>

      <section className="ui-panel">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Documentos pagables</h2>
            <p className="text-sm text-gray-600">Facturas conformadas y gastos registrados con acreedor e importe pendiente.</p>
          </div>
          <span className="text-sm text-gray-500">{invoiceDocuments.length + expenseDocuments.length} pendientes</span>
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <table className="ui-table min-w-[560px]">
            <thead>
              <tr><th scope="col">Tipo</th><th scope="col">Documento</th><th scope="col">Acreedor</th><th scope="col" className="text-right">Pendiente</th><th scope="col">Acción</th></tr>
            </thead>
            <tbody className="divide-y">
              {[...invoiceDocuments, ...expenseDocuments].map((document) => (
                <tr key={`${document.destinationType}-${document.id}`}>
                  <td className="text-xs text-gray-600">{document.destinationType === "INVOICE" ? "Factura" : "Gasto"}</td>
                  <td className="font-medium [overflow-wrap:anywhere]">{document.label}</td>
                  <td className="[overflow-wrap:anywhere]">{document.creditorName}</td>
                  <td className="text-right font-semibold tabular-nums">{euros(document.pending)}</td>
                  <td><button type="button" onClick={() => selectDocument(document)} className="ui-button ui-button-primary ui-button-small">Pagar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {invoiceDocuments.length + expenseDocuments.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No hay documentos pendientes de pago.</p>}
        </div>
      </section>

      {selected && (
        <section className="ui-panel">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-gray-900">Registrar pago</h2>
              <p className="text-sm text-gray-700 [overflow-wrap:anywhere]">{selected.label} · {selected.creditorName}</p>
              <p className="text-xs text-gray-600">El importe total se calcula a partir de las aplicaciones.</p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="ui-button">Cancelar</button>
          </div>
          <form onSubmit={submitPayment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="min-w-0 text-xs font-medium text-gray-700">
              Fecha
              <input type="date" value={payment.date} onChange={(event) => setPayment({ ...payment, date: event.target.value })} className="mt-1 block w-full" required />
            </label>
            <label className="min-w-0 text-xs font-medium text-gray-700">
              Medio
              <select value={payment.methodId} onChange={(event) => setPayment({ ...payment, methodId: event.target.value })} className="mt-1 block w-full" required>
                <option value="">Seleccionar...</option>
                {(config?.paymentMethods || []).map((method) => <option key={method.id} value={method.id}>{paymentMethodLabel(method.type)}{method.transactionLimit ? ` · máx. ${euros(method.transactionLimit)}` : ""}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs font-medium text-gray-700">
              Cuenta de origen
              <select value={payment.accountId} onChange={(event) => setPayment({ ...payment, accountId: event.target.value })} className="mt-1 block w-full" required>
                <option value="">Seleccionar...</option>
                {availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.description} · saldo {euros(account.theoreticalBalance)}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs font-medium text-gray-700">
              Aplicar
              <input type="number" min="0.01" max={selected.pending} step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} className="mt-1 block w-full" required />
            </label>
            <div className="flex justify-end border-t pt-4 sm:col-span-2 lg:col-span-4">
              <button type="submit" disabled={saving || !config?.accounts.length || !config?.paymentMethods.length} className="ui-button ui-button-primary">{saving ? "Registrando..." : "Confirmar salida"}</button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
