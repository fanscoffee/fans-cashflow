# OrderTable y SortableHeader

Fuente: [`orders/order-table.tsx`](../../src/components/orders/order-table.tsx). Presentacional escritorio.

## OrderTable

Props `orders`, `canEdit`, `canDelete`, `onEdit`, `onDelete`, `onToggleStatus`, `sortField`, `sortDirection`, `onSort`, `showCouponBadge=false`. Sin estado/efecto/HTTP.

Filas con fechas/contacto/destino/comentario/estados, badges y OrderActions. Orden se controla en padre, no modifica DB.

## SortableHeader

`field`, `label`, `sortField`, `sortDirection`, `onSort`; encabezado/botón con indicador de dirección; click llama onSort(field). Sin estado propio. Tabla semántica, pero verificar aria de orden si se mejora accesibilidad.

[Lista](order-list.md).
