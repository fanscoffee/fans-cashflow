"use client"

import { useState, useMemo } from "react"
import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import { useOrders } from "@/hooks/useOrders"
import { useOrderFilters, type StatusFilter } from "@/hooks/useOrderFilters"
import type { Order, OrderFormData } from "@/types/order"
import OrderForm from "@/components/orders/order-form"
import OrderList from "@/components/orders/order-list"
import OrderFilters from "@/components/orders/order-filters"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "paid", label: "Pagados" },
  { value: "delivered", label: "Entregados" },
]

function FilterBar({
  searchTerm,
  setSearchTerm,
  statusFilter,
  setStatusFilter,
}: {
  searchTerm: string
  setSearchTerm: (v: string) => void
  statusFilter: StatusFilter
  setStatusFilter: (v: StatusFilter) => void
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <svg
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          type="text"
          placeholder="Buscar por nombre o teléfono..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {statusOptions.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setStatusFilter(opt.value)}
            aria-pressed={statusFilter === opt.value}
            className={`ui-button ui-button-small ${statusFilter === opt.value ? "ui-button-primary" : ""}`}
          >
            {opt.label}
          </button>
        ))}
        {(searchTerm || statusFilter !== "all") && (
          <button
            onClick={() => {
              setSearchTerm("")
              setStatusFilter("all")
            }}
            className="ui-button ui-button-small ui-button-subtle"
          >
            Limpiar
          </button>
        )}
      </div>
    </div>
  )
}

export default function OrdersPage() {
  const { data: session, status } = useSession()
  const initDate = new Date()
  const [selectedMonth, setSelectedMonth] = useState(initDate.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(initDate.getFullYear())
  const [initialized] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingOrder, setEditingOrder] = useState<Order | null>(null)
  const [saving, setSaving] = useState(false)
  const [showPast, setShowPast] = useState(false)



  const showFilters = hasAnyRole(session?.user?.role, [UserRole.ADMIN, UserRole.PARTNER])

  const { orders, loading, error, success, canEdit, canDelete, createOrder, updateOrder, deleteOrder, toggleOrderStatus, clearMessages } = useOrders(
    showFilters && initialized ? { month: selectedMonth, year: selectedYear } : undefined
  )

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const { upcomingOrders, pastOrders } = useMemo(() => {
    const upcoming: Order[] = []
    const past: Order[] = []
    for (const order of orders) {
      if (new Date(order.deliveryDate) >= today) {
        upcoming.push(order)
      } else {
        past.push(order)
      }
    }
    return { upcomingOrders: upcoming, pastOrders: past }
  }, [orders, today])

  const upcomingFilters = useOrderFilters(upcomingOrders)
  const pastFilters = useOrderFilters(pastOrders)

  function handleCancel() {
    setShowForm(false)
    setEditingOrder(null)
    clearMessages()
  }

  function handleEdit(order: Order) {
    setEditingOrder(order)
    setShowForm(true)
    clearMessages()
  }

  async function handleSubmit(data: OrderFormData) {
    setSaving(true)
    const deliveryDate = new Date(`${data.deliveryDate}T${data.deliveryTime}:00`).toISOString()
    const payload = {
      clientName: data.clientName,
      clientPhone: data.clientPhone,
      deliveryDate,
      deliveryLocation: data.deliveryLocation,
      comment: data.comment || undefined,
    }

    const ok = editingOrder
      ? await updateOrder(editingOrder.id, payload)
      : await createOrder(payload)

    setSaving(false)
    if (ok) {
      setShowForm(false)
      setEditingOrder(null)
    }
    return ok
  }

  async function handleDelete(orderId: string) {
    await deleteOrder(orderId)
  }

  if (status === "loading" || loading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-gray-500">Cargando...</p>
      </div>
    )
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle="Encargos" />

      <main className="app-container app-content">
        {error && (
          <div className="ui-notice ui-notice-error" role="alert">{error}</div>
        )}
        {success && (
          <div className="ui-notice ui-notice-success" role="status">{success}</div>
        )}

        <section className="ui-panel">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Encargos</h2>
            <div className="grid w-full grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap">
              {showFilters && (
                <OrderFilters
                  selectedMonth={selectedMonth}
                  selectedYear={selectedYear}
                  onMonthChange={setSelectedMonth}
                  onYearChange={setSelectedYear}
                  orders={orders}
                />
              )}
              <button
                onClick={() => {
                  handleCancel()
                  setShowForm(!showForm)
                }}
                className={`ui-button w-full sm:w-auto ${showForm ? "" : "ui-button-primary"}`}
              >
                {showForm ? "Cancelar" : "+ Nuevo"}
              </button>
            </div>
          </div>

          {showForm && (
            <OrderForm
              initialValues={editingOrder ?? undefined}
              onSubmit={handleSubmit}
              onCancel={handleCancel}
              saving={saving}
            />
          )}

          {upcomingOrders.length > 0 && (
            <FilterBar
              searchTerm={upcomingFilters.searchTerm}
              setSearchTerm={upcomingFilters.setSearchTerm}
              statusFilter={upcomingFilters.statusFilter}
              setStatusFilter={upcomingFilters.setStatusFilter}
            />
          )}

          {upcomingOrders.length === 0 ? (
            <p className="text-sm text-gray-500">
              No hay encargos para este período.
            </p>
          ) : upcomingFilters.filteredOrders.length === 0 ? (
            <p className="text-sm text-gray-500">
              No se encontraron encargos con los filtros aplicados.
            </p>
          ) : (
            <OrderList
              orders={upcomingFilters.filteredOrders}
              canEdit={canEdit}
              canDelete={canDelete}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onToggleStatus={toggleOrderStatus}
              sortField={upcomingFilters.sortField}
               sortDirection={upcomingFilters.sortDirection}
               onSort={upcomingFilters.handleSort}
                showCouponBadge={showFilters && isCouponCapabilityEnabled()}
            />
          )}
        </section>

        {showFilters && pastOrders.length > 0 && (
          <section className="ui-card">
            <button
              onClick={() => setShowPast(!showPast)}
              aria-expanded={showPast}
              className="flex w-full items-center justify-between p-4 text-left"
            >
              <span className="text-sm font-medium text-gray-700">
                Encargos pasados ({pastOrders.length})
              </span>
              <svg
                className={`h-5 w-5 text-gray-400 transition-transform ${showPast ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showPast && (
              <div className="border-t px-4 pb-4">
                {pastOrders.length > 0 && (
                  <FilterBar
                    searchTerm={pastFilters.searchTerm}
                    setSearchTerm={pastFilters.setSearchTerm}
                    statusFilter={pastFilters.statusFilter}
                    setStatusFilter={pastFilters.setStatusFilter}
                  />
                )}
                {pastFilters.filteredOrders.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    No se encontraron encargos con los filtros aplicados.
                  </p>
                ) : (
                  <OrderList
                    orders={pastFilters.filteredOrders}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onToggleStatus={toggleOrderStatus}
                    sortField={pastFilters.sortField}
                    sortDirection={pastFilters.sortDirection}
                    onSort={pastFilters.handleSort}
                     showCouponBadge={showFilters && isCouponCapabilityEnabled()}
                  />
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
