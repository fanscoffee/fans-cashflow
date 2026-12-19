# OrdersPage y FilterBar

Fuente: [`src/app/encargos/orders-client.tsx`](../../src/app/encargos/orders-client.tsx). Cliente dinámico de `/encargos`.

## OrdersPage

Sin props. `useOrders` controla datos/mensajes/CRUD; `useOrderFilters` búsqueda, estado y orden. Estado local mes/año, alta/editor/saving, mostrar anteriores e inicialización.

Acciones: mes/año recargan; buscar/estado/orden filtran memoria; mostrar anteriores cambia subconjunto; alta/editar abren OrderForm; guardar delega hook, cierra si éxito; cancelar descarta formulario; borrar/toggle delegan hook. Exportación en OrderFilters; render OrderList responsive y pendientes de cupón según rol.

Errores/mensajes del hook y saving de formulario; edición/borrado gestores, alta/toggle sesión. No convertir ordenamiento local en nuevo endpoint.

## FilterBar

Props `searchTerm:string`, `setSearchTerm(v)`, `statusFilter:StatusFilter`, `setStatusFilter(v)`. Búsqueda y botones de estado, sin estado/efecto/HTTP propios. Cambia filtros del hook; no persistencia. El tipo contempla `pending` pero hook no implementa filtro específico.

[Encargos](../flows/orders-coupons.md).
