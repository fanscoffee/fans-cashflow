# CurrentExpensesTracking

Fuente: [`inventory/current-expenses-tracking.tsx`](../../src/components/inventory/current-expenses-tracking.tsx). Cliente en páginas facturas; prop `canAccess:boolean`.

Estado página/resultado, mes/búsqueda/debounced, revisión, formulario/entidad extra, loading/deleting y mensajes de lista/mutación. Carga GET pagos/gastos con AbortController; sin acceso no debe cargar listado.

Acciones: seleccionar mes/buscar/paginar; gasto extra abre CurrentExpenseForm recordando entidad; editar abre gasto permitido; anular confirma DELETE; cancelar/saved cierran y éxito recarga. Presenta turno o «Sin turno», estado y autor; no autoriza ni paga desde este panel.

API exige permisos/periodo/estado/aplicaciones y propiedad para empleado; edición invalida autorización. Anulación VOID conserva historial y puede recalcular fondos. Error de lectura independiente de error de mutación; título enfocado en editor. [Pagos y gastos](../flows/payments.md).
