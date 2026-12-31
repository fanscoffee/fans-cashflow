# InvoicesPanel

Fuente: [`inventory/invoices-panel.tsx`](../../src/components/inventory/invoices-panel.tsx). Cliente sin props en facturas admin/socio.

Estado vista/lista/seleccionado/búsqueda/página/total, loading/saving/error/éxito. Efecto GET facturas por query. Depende de InvoiceForm/InvoiceActions y paneles de vínculo contable.

| Acción | Ejecución |
|---|---|
| Nueva / editar | Convierte detalle a formulario; guardar POST/PATCH |
| Guardar con documento/conformidad | Después de guardar: multipart POST adjuntos y PATCH conformar; **no atómico** |
| Validar desde detalle | [InvoiceValidation](invoice-validation.md), también para vinculadas: adjunto/revisión/confirmación, PATCH conformar con versión, sin editar documento ni registrar pagos |
| Ver detalle / volver | GET `[id]`, muestra líneas/impuestos/alertas/vínculo y datos históricos de pago solo consulta |
| Vincular captura | AccountingCaptureLinkPanel |
| Resolver incidencia | Pide motivo, PATCH resolver-incidencia, recarga |
| Eliminar | Confirma, DELETE, recarga |
| Buscar/paginar/cancelar | Query o vista local; cancelar no revierte guardado parcial |

Error de adjunto/conformidad puede dejar factura creada. PATCH solo ADMIN aunque detalle ofrezca editar a PARTNER. Borrar no permitido si vinculada/pagos; resolver no cambia importes. Errores/saving visibles; menús con permisos derivados no sustituyen API. [Facturas](../flows/invoices.md).

Lista sin columna Pago: ya no se registra ni se presenta deuda actual de facturas. Detalle informa de la retirada y conserva fecha/importe/estado previos bajo «Datos históricos de pago (solo consulta)» cuando existen. Convertir detalle a formulario no copia esos tres campos; editar no debe reiniciar el historial en servidor.

GET detalle entrega permisos por entidad (`canValidate`, `canUploadAttachment`) y `updatedAt`, con respuesta privada sin caché. Validación solo visible para gestores autorizados en DRAFT/IN_REVIEW/ISSUE; no requiere desvincular ni permiso de edición ADMIN. Falta adjunto permite subir original por la API existente, si REGISTER. Si cambia la versión se exige recargar y revisar de nuevo. Éxito muestra «Factura validada correctamente» y actualiza detalle/listado; errores de detalle también son visibles. Conformadas/anuladas no ofrecen validar.
