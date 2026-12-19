# AccountingPanel

Fuente: [`accounting/accounting-panel.tsx`](../../src/components/accounting/accounting-panel.tsx). Cliente sin props en `/gestoria`; sesión/roles.

Estado vistas/lista/edición/ID de conciliación o vínculo, búsqueda/mes/año habilitado/página/total, loading/saving/mensajes, exportando/rango. Efecto GET capturas por filtros.

| Acción | Ejecución |
|---|---|
| Leer factura / manual | AccountingInvoiceForm con origen correspondiente |
| Editar / guardar | POST/PATCH captura; éxito vuelve y recarga |
| Borrar | Confirmación y DELETE; vinculada bloqueada |
| Revisar/vincular | AccountingReconciliationPanel; vínculo existente o propuestas |
| Buscar/fecha/limpiar/paginar | Query de listado; sin escritura de captura |
| Exportar desde/hasta | GET gestoria/export, blob XLSX, error/disabled |
| Cancelar/volver | Vista local; no revierte operaciones ya confirmadas |

Campos vinculados se bloquean por API y acciones. Duplicado avisa, no fusiona. Selector de vínculo a factura existente usa panel dedicado cuando corresponde; no completar facturas por inferencia. [Gestoría](../flows/accounting.md).
