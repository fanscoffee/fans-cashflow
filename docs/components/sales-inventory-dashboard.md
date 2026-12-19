# SalesInventoryDashboard y Card

Fuente: [`sales-inventory-dashboard.tsx`](../../src/components/sales-inventory-dashboard.tsx). Cliente dentro de Dashboard. Props obligatorias `month:number`, `year:number`.

Estado payload/loading; efecto consulta GET venta-inventario al cambiar periodo. Presenta OK/INCOMPLETE, conteos actual/anterior, ventas teóricas/reales, diferencias y advertencias; no hay mutaciones ni acción correctora automática.

Datos ausentes no equivalen a cero ventas; ver advertencias de productos sin configuración y cierres sin ticket. Manejo de errores de lectura limitado.

## Card

`label`, `value` strings, `tone="text-gray-900"` opcional: KPI visual, sin efectos/controles. Distinto del Card de Dashboard.

[Fórmulas](../flows/exports.md).
