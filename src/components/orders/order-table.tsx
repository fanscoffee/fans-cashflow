import type { Order } from "@/types/order"
import type { SortField, SortDirection } from "@/hooks/useOrderFilters"
import OrderActions from "./order-actions"
import OrderLocationBadge from "./order-location-badge"
import OrderCouponBadge from "./order-coupon-badge"

interface SortableHeaderProps {
  field: SortField
  label: string
  sortField: SortField
  sortDirection: SortDirection
  onSort: (field: SortField) => void
}

function SortableHeader({ field, label, sortField, sortDirection, onSort }: SortableHeaderProps) {
  const isActive = sortField === field
  return (
    <th
      className="cursor-pointer select-none hover:text-primary"
      onClick={() => onSort(field)}
    >
      <div className="flex items-center gap-1">
        {label}
        <span className="inline-flex w-3 flex-col items-center">
          <svg
            className={`h-2 ${isActive && sortDirection === "asc" ? "text-gray-900" : "text-gray-300"}`}
            viewBox="0 0 10 6"
            fill="currentColor"
          >
            <path d="M5 0L10 6H0L5 0Z" />
          </svg>
          <svg
            className={`h-2 -mt-0.5 ${isActive && sortDirection === "desc" ? "text-gray-900" : "text-gray-300"}`}
            viewBox="0 0 10 6"
            fill="currentColor"
          >
            <path d="M5 6L0 0H10L5 6Z" />
          </svg>
        </span>
      </div>
    </th>
  )
}

interface OrderTableProps {
  orders: Order[]
  canEdit: boolean
  canDelete: boolean
  onEdit: (order: Order) => void
  onDelete: (orderId: string) => void
  onToggleStatus: (orderId: string, field: "isPaid" | "isDelivered", value: boolean) => void
  sortField: SortField
  sortDirection: SortDirection
  onSort: (field: SortField) => void
  showCouponBadge?: boolean
}

export default function OrderTable({
  orders,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onToggleStatus,
  sortField,
  sortDirection,
  onSort,
  showCouponBadge = false,
}: OrderTableProps) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border sm:block">
      <table className="ui-table">
        <thead>
          <tr>
            <SortableHeader field="createdAt" label="Creado" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <SortableHeader field="deliveryDate" label="Entrega" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <th>Destino</th>
            <SortableHeader field="clientName" label="Cliente" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <SortableHeader field="clientPhone" label="Teléfono" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <th>Comentario</th>
            <th>Creado por</th>
            <th className="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {orders.map((order) => {
            const delivery = new Date(order.deliveryDate)
            const created = new Date(order.createdAt)
            return (
              <tr key={order.id} className="hover:bg-gray-50">
                <td className="whitespace-nowrap py-3">
                  {created.toLocaleDateString("es-ES")}
                </td>
                <td className="whitespace-nowrap py-3">
                  {delivery.toLocaleDateString("es-ES")}{" "}
                  {delivery.toLocaleTimeString("es-ES", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </td>
                <td className="py-3">
                  <OrderLocationBadge location={order.deliveryLocation} />
                </td>
                <td className="py-3 font-medium text-gray-900">{order.clientName}</td>
                <td className="whitespace-nowrap py-3">{order.clientPhone}</td>
                <td className="max-w-[200px] truncate py-3 text-gray-600">
                  {order.comment || "—"}
                </td>
                <td className="py-3 text-gray-600">
                  {order.createdBy?.name || order.createdBy?.email || "—"}
                </td>
                <td className="py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {order.isPaid && (
                      <span className="ui-badge bg-green-50 text-green-700">
                        Pagado
                      </span>
                    )}
                    {order.isDelivered && (
                      <span className="ui-badge bg-blue-50 text-blue-700">
                        Entregado
                      </span>
                    )}
                    {showCouponBadge && <OrderCouponBadge coupon={order.coupon} />}
                    <OrderActions
                      order={order}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onToggleStatus={onToggleStatus}
                    />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
