# OrderActions, PaidIcon y DeliveredIcon

Fuente: [`orders/order-actions.tsx`](../../src/components/orders/order-actions.tsx). Cliente.

## OrderActions

Props `order`, `canEdit`, `canDelete`, `onEdit`, `onDelete`, `onToggleStatus`. Estado menú/posición; menú fixed con listener mousedown exterior, sin portal ni listener Escape.

Botones pagado/entregado llaman toggle del padre; edición/borrado disponibles según flags, menú cierra antes de callback. Sin fetch/confirmación de negocio propios. Toggle entregado puede generar cupón en servidor; pagado es booleano, no registro de Payment.

## PaidIcon

`active:boolean`; SVG/indicador visual de pagado, sin estado/acción.

## DeliveredIcon

`active:boolean`; SVG/indicador de entregado, sin estado/acción.

Los botones contenedores aportan etiqueta/título, no debe dependerse solo del color de iconos. [Flujo](../flows/orders-coupons.md).
