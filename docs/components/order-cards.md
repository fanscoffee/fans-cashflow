# OrderCards

Fuente: [`orders/order-cards.tsx`](../../src/components/orders/order-cards.tsx). Presentacional responsive.

Props `orders`, `canEdit`, `canDelete`, `onEdit`, `onDelete`, `onToggleStatus`, `showCouponBadge=false`. Sin estado/efectos/peticiones.

Cada tarjeta muestra contacto, entrega/destino/comentario y estado; compone OrderActions, OrderLocationBadge y cupón si habilitado. Acciones van al padre; no comparte automáticamente ni calcula vencimiento en servidor. [Encargos](../flows/orders-coupons.md).
