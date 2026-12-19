# InvoicesPanel

Fuente: [`inventory/invoices-panel.tsx`](../../src/components/inventory/invoices-panel.tsx). Cliente sin props en facturas admin/socio.

Estado vista/lista/seleccionado/búsqueda/página/total, loading/saving/error/éxito. Efecto GET facturas por query. Depende de InvoiceForm/InvoiceActions y paneles de vínculo contable.

| Acción | Ejecución |
|---|---|
| Nueva / editar | Convierte detalle a formulario; guardar POST/PATCH |
| Guardar con documento/conformidad | Después de guardar: multipart POST adjuntos y PATCH conformar; **no atómico** |
| Ver detalle / volver | GET `[id]`, muestra líneas/impuestos/alertas/pagos/vínculo |
| Vincular captura | AccountingCaptureLinkPanel |
| Resolver incidencia | Pide motivo, PATCH resolver-incidencia, recarga |
| Eliminar | Confirma, DELETE, recarga |
| Buscar/paginar/cancelar | Query o vista local; cancelar no revierte guardado parcial |

Error de adjunto/conformidad puede dejar factura creada. PATCH solo ADMIN aunque detalle ofrezca editar a PARTNER. Borrar no permitido si vinculada/pagos; resolver no cambia importes. Errores/saving visibles; menús con permisos derivados no sustituyen API. [Facturas](../flows/invoices.md).
