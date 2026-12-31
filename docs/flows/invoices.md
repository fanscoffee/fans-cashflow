# Factura operativa: del formulario a conformidad

## Captura de datos

Gestor en facturas → InvoiceForm, manual/OCR local. Selecciona proveedor/entidad/tipo, datos fiscales, líneas/impuestos y albaranes libres, importes/retención y documento. Inputs y cancelación detallados en [componente](../components/invoice-form.md).

Servidor [invoices.ts](../../src/lib/invoices.ts) valida proveedor/NIF emisor, receptor previsto, número/fecha/domicilio/líneas/totales; cotejo con albaranes produce alertas. `status:CONFIRMADA` no equivale al workflow de conformidad documental. Ya no se registran pagos de facturas.

## Tres fases independientes

1. **POST/PATCH factura**: guarda DRAFT y líneas/impuestos/vínculos de albarán, devuelve invoice.
2. **POST adjunto** multipart si archivo: valida contenido MIME/tamaño y función REGISTER, sube Storage y guarda PaymentAttachment.
3. **PATCH conformar**: ADMIN/PARTNER con función AUTHORIZE y periodo abierto; adjunto existente, importe conformado + retenido no superior al total (Decimal, diferencia admitida hasta .009 por debajo), motivo si retenido. Workflow CONFIRMED/PARTIALLY_CONFIRMED.

No hay transacción distribuida ni endpoint único: éxito parcial deja factura guardada si falla archivo/conformidad. Error visible, usuario debe revisar listado antes de reintentar alta; cancelar no elimina borrador ya creado.

Desde el cambio del 31-12-2026, conformar guarda `confirmedById`/`confirmedAt` del **validador actual**, en la misma transacción que el estado y la auditoría FACTURA_CONFORMADA; auditoría conserva los valores anteriores. Al crear siguen inicializados por el circuito legacy, por lo que un borrador no acredita validación. No se corrige retroactivamente la atribución de facturas conformadas con código anterior. La conformidad no habilita registrar pagos.

## Validar desde el detalle sin editar la factura

Para cerrar el circuito de facturas creadas/vinculadas desde Gestoría, el detalle dispone de [Validación documental](../components/invoice-validation.md). Funciona con y sin captura vinculada, sin volver a crear/editar/desvincular el documento.

1. Abrir la factura y revisar datos fiscales, líneas, totales, albaranes y alertas.
2. Si falta adjunto, «Guardar adjunto» permite añadir PDF/JPG/PNG de hasta 6 MiB mediante la API existente, con permiso REGISTER. Se guarda como operación independiente y **no valida**; se conserva aunque luego falle/cancele la validación.
3. Marcar «He revisado…», pulsar **Validar factura** y aceptar la confirmación con referencia/total/aviso de no pago. Sin revisión, adjunto, entidad o versión no se permite enviar.
4. PATCH conformar recibe `updatedAt` del documento revisado. Opcional por compatibilidad con el alta/formulario anteriores; el detalle nuevo siempre lo envía. Diferencia de versión o compare-and-set fallido de estado+versión devuelve **409 INVOICE_CHANGED**; UI desmarca/bloquea y ofrece recargar/revisar de nuevo.
5. Se conforma el total, o total menos retención existente conservando ésta y su motivo. No se editan importes fiscales, proveedor, líneas, albaranes, vínculo de Gestoría ni datos históricos de pago. La auditoría y usuario/fecha de validación son transaccionales.

GET detalle solo ADMIN/PARTNER; añade `permissions.canValidate` (AUTHORIZE) y `permissions.canUploadAttachment` (REGISTER) por entidad, con `Cache-Control: private, no-store`. UI no basta: PATCH exige rol gestor **y** AUTHORIZE. Estados elegibles DRAFT/IN_REVIEW/ISSUE; conformadas/parciales/anuladas no se revalidan. No se aprueban automáticamente otras facturas ni se limpian alertas/resuelven incidencias implícitamente.

Al completar, detalle/listado muestran Conformada o Parcialmente conformada y se aplica la elegibilidad de exportación existente, sujeta al resto de filtros/periodo. Periodo cerrado, falta de permiso/adjunto u otros errores no se saltan. **No se registra pago alguno** ni se migra/repara ningún dato por desplegar este cambio.

## Consultar/editar

Lista/búsqueda/paginación GET, detalle GET. PATCH requiere ADMIN, sin captura vinculada y sin conformidad bloqueante; UI puede ofrecerlo a PARTNER pero recibe 403. Reemplaza contenido y recalcula alertas según handler.

## Resolver y eliminar

Resolver incidencia por G con motivo 3–500 → limpia alertas/audita; workflow DRAFT salvo paymentStatus PAGADA, entonces CONFIRMED. No modifica importes/pagos.

Borrar por G, sin captura vinculada ni aplicaciones/pagos: libera albaranes, borra cascadas/audita; después intenta quitar archivos Storage. Error externo puede dejar residuo aunque transacción DB ya haya terminado. Confirmación cancelada no escribe.

## Enlaces y pagos

Vincular captura existente exige NIF **y** número; otro circuito crea factura desde albaranes. [Gestoría](accounting.md). Ni factura operativa ni captura aislada permiten nuevos pagos. [Retirada y conservación histórica](payments.md#pagos-de-facturas-retirados).

Formulario sin fecha/importe pagado; OCR no extrae fecha de pago. POST/PATCH rechazan valores nuevos de pago, tolerando defaults antiguos vacíos/cero; el alta deja fecha/importe nulos y editar no reinicia estado/fecha/importe históricos. «Forma de pago (documento)» es solo metadato. Lista sin columna de pagos; detalle financiero anterior explícitamente histórico y solo consulta. No se eliminan campos/relaciones del esquema, ni pagos ni auditorías, ni se impide anular/conciliar pagos anteriores con los controles previos.

[API](../api/accounting.md) · [Adjuntos](../integrations.md).
