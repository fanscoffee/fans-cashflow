# OrderFilters

Fuente: [`orders/order-filters.tsx`](../../src/components/orders/order-filters.tsx). Cliente/presentacional de OrdersPage.

Props `selectedMonth`, `selectedYear`, `onMonthChange`, `onYearChange`, `orders:Order[]`. Sin estado ni efecto de carga.

Selects llaman al padre; exportar genera CSV de `orders` recibidos, no consulta todos los encargos ni crea archivo en servidor. Si recibe subconjunto filtrado, eso limita exportación. Controles de periodo identificados; no modifica registros. [Exportaciones](../flows/exports.md).
