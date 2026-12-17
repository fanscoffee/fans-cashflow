import { downloadCSV } from "@/lib/csv"
import { MONTH_NAMES } from "@/lib/constants"
import { ORDER_DELIVERY_LOCATION_LABELS, type Order } from "@/types/order"

interface OrderFiltersProps {
  selectedMonth: number
  selectedYear: number
  onMonthChange: (month: number) => void
  onYearChange: (year: number) => void
  orders: Order[]
}

export default function OrderFilters({
  selectedMonth,
  selectedYear,
  onMonthChange,
  onYearChange,
  orders,
}: OrderFiltersProps) {
  function handleExport() {
    const data = orders.map((order) => {
      const delivery = new Date(order.deliveryDate)
      const created = new Date(order.createdAt)
      return {
        Created: created.toLocaleDateString("es-ES"),
        Entrega: delivery.toLocaleDateString("es-ES"),
        HoraEntrega: delivery.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        Cliente: order.clientName,
        Telefono: order.clientPhone,
        Destino: order.deliveryLocation ? ORDER_DELIVERY_LOCATION_LABELS[order.deliveryLocation] : "",
        Comentario: order.comment || "",
        CreatedPor: order.createdBy?.name || order.createdBy?.email || "",
      }
    })
    const filename = `encargos-${selectedYear}-${String(selectedMonth).padStart(2, "0")}.csv`
    downloadCSV(data, filename)
  }

  return (
    <>
      <select
        value={selectedMonth}
        onChange={(e) => onMonthChange(parseInt(e.target.value))}
        className="w-full sm:w-auto"
      >
        {MONTH_NAMES.map((name, i) => (
          <option key={i + 1} value={i + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        value={selectedYear}
        onChange={(e) => onYearChange(parseInt(e.target.value))}
        className="w-full sm:w-auto"
      >
        {[
          new Date().getFullYear(),
          new Date().getFullYear() - 1,
          new Date().getFullYear() - 2,
        ].map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <button
        onClick={handleExport}
        disabled={orders.length === 0}
        className="ui-button w-full sm:w-auto"
      >
        Exportar
      </button>
    </>
  )
}
