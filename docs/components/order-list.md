# OrderList

Fuente: [`orders/order-list.tsx`](../../src/components/orders/order-list.tsx). Composición presentacional.

Props `orders`, `canEdit`, `canDelete`, `onEdit`, `onDelete`, `onToggleStatus`, `sortField`, `sortDirection`, `onSort`, `showCouponBadge=false`. Sin estado/efectos/HTTP.

Presenta vacío o OrderCards móvil/OrderTable escritorio, pasando capacidades/callbacks. No son dos mutaciones independientes: ambos renderizadores delegan el mismo handler del padre. Roles no se validan aquí. [Cards](order-cards.md) · [tabla](order-table.md).
