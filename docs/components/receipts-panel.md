# ReceiptsPanel

Fuente: [`inventory/receipts-panel.tsx`](../../src/components/inventory/receipts-panel.tsx). Cliente en InventoryPage y página empleado. Props `canDelete=true`, `canEdit=false`, `canReview=false`, `initialView="list"`.

Estado vista/lista paginada/revisión, filtros búsqueda/proveedor/fechas/revisión, proveedores, seleccionado/detalle/loading, saving/revisión y mensajes separados de lista. Carga con abort; base 20 por página, límite API 100.

| Control | Acción |
|---|---|
| Nuevo / editar | ReceiptForm → POST/PATCH; éxito listado recargado, edición requiere albarán libre |
| Buscar/filtros/paginación | GET recepciones; reset/cancelación de carga previa |
| Ver detalle / volver | GET `[id]`, resumen fiscal y vínculo |
| Revisado checkbox | PATCH revision con `{reviewed,updatedAt}`; conflicto obliga recargar |
| Borrar | Confirmación → DELETE; bloqueado si vinculado |
| Cancelar formulario | Cambia vista sin mutación |

Permisos de props solo interfaz; API decide. Edición resetea revisión; marcar revisión no cambia versión de contenido. Etiquetas/checkbox revisado y loading específico; fallos de lectura y escritura diferenciados. [Flujo](../flows/receipts.md).
