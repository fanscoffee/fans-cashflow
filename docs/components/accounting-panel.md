# AccountingPanel

Fuente: [`accounting/accounting-panel.tsx`](../../src/components/accounting/accounting-panel.tsx). Cliente sin props en `/gestoria`; sesión/roles.

Estado vistas/lista/edición/ID de conciliación o vínculo, búsqueda/mes/año habilitado/página/total, loading/saving/mensajes, exportando/rango. Efecto GET capturas por filtros.

Mantiene `duplicateWarning` con instantánea de formulario y coincidencias del servidor. Ante 409 `ACCOUNTING_DUPLICATE` no cierra ni recarga la lista: pasa el aviso al formulario. La confirmación explícita reenvía los IDs revisados; al abrir otra alta/edición o iniciar otro guardado se limpia el aviso anterior.

| Acción | Ejecución |
|---|---|
| Leer factura / manual | AccountingInvoiceForm con origen correspondiente |
| Editar / guardar | POST/PATCH captura; éxito vuelve y recarga |
| Borrar | Confirmación y DELETE; vinculada bloqueada |
| Revisar/vincular | AccountingReconciliationPanel; vínculo existente o propuestas |
| Buscar/fecha/limpiar/paginar | Query de listado; sin escritura de captura |
| Exportar desde/hasta | GET gestoria/export, blob XLSX, error/disabled |
| Cancelar/volver | Vista local; no revierte operaciones ya confirmadas |

Campos vinculados se bloquean por API y acciones. Duplicado exige revisión antes de guardar, no fusiona. En el listado, las alertas persistidas que contienen «duplicado» se muestran bajo el número en un desplegable «Posible duplicado»; no es un recálculo global de históricos. Selector de vínculo a factura existente usa panel dedicado cuando corresponde; no completar facturas por inferencia. [Gestoría](../flows/accounting.md).
