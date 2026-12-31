# AccountingReconciliationPanel

Fuente: [`accounting/accounting-reconciliation-panel.tsx`](../../src/components/accounting/accounting-reconciliation-panel.tsx). Cliente. Props `captureId`, `canUnlink:boolean`, `onBack`, `onComplete(message)`.

Estado payload, IDs seleccionados, proveedor/entidad/incluir transporte/excepción, loading/saving/error. Efecto GET sugerencias: **puede escribir supplierId/estado sugerido**; no es lectura pura.

La carga acepta `supplierId` para consultar la selección manual sin persistirla. Cambiar proveedor recarga sus albaranes, borra selección/motivo anteriores y mantiene la entidad elegida; refrescar conserva ese proveedor. AbortController y contador de petición evitan mostrar respuestas antiguas. Fallo de recarga oculta los albaranes previos y permite reintentar el proveedor seleccionado. No se muestra un candidato como seleccionado si el servidor no ha resuelto y consultado ese proveedor.

Acciones: seleccionar proveedor/albaranes y transporte, justificar NIF ausente/discrepante; vincular confirma y POST, crea factura nueva; éxito callback/recarga. Desvincular requiere canUnlink, prompt motivo y DELETE vinculo, conserva factura. Volver no confirma vínculo pero no revierte estado sugerido ya guardado.

Muestra puntuaciones/alertas/importes/workflow/vínculo; no autoselección equivalente a autorización. Selección inválida/conflicto de factura/albarán muestra error; saving bloquea repetir. NIF/número y locks se validan en servidor. [Gestoría](../flows/accounting.md).

Incluye [Detalles de la factura capturada](accounting-capture-details.md), solo consulta: fecha de factura/registro, concepto, entidad original, tipo, origen, forma de pago documental, bases/cuotas de IVA estándar/otros tipos, IRPF y totales guardados. Sigue visible al seleccionar albaranes y para vinculadas/gastos. No recalcula la captura ni la cambia al modificar entidad/transporte/proveedor; no añade consultas ni campos al POST de vinculación. Datos opcionales no informados se distinguen de ceros reales. Se conserva el comportamiento auxiliar existente del GET al abrir.
