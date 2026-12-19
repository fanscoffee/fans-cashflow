# Factura operativa: del formulario a conformidad

## Captura de datos

Gestor en facturas → InvoiceForm, manual/OCR local. Selecciona proveedor/entidad/tipo, datos fiscales, líneas/impuestos y albaranes libres, importes/retención y documento. Inputs y cancelación detallados en [componente](../components/invoice-form.md).

Servidor [invoices.ts](../../src/lib/invoices.ts) valida proveedor/NIF emisor, receptor previsto, número/fecha/domicilio/líneas/totales; cotejo con albaranes produce alertas. No usar texto `status:CONFIRMADA` como conformidad de pagos.

## Tres fases independientes

1. **POST/PATCH factura**: guarda DRAFT y líneas/impuestos/vínculos de albarán, devuelve invoice.
2. **POST adjunto** multipart si archivo: valida contenido MIME/tamaño y función REGISTER, sube Storage y guarda PaymentAttachment.
3. **PATCH conformar**: función AUTHORIZE y periodo abierto; adjunto existente, importe conformado + retenido = total (tolerancia .009), motivo si retenido. Workflow CONFIRMED/PARTIALLY_CONFIRMED.

No hay transacción distribuida ni endpoint único: éxito parcial deja factura guardada si falla archivo/conformidad. Error visible, usuario debe revisar listado antes de reintentar alta; cancelar no elimina borrador ya creado.

`confirmedById` se fija al crear; conformar no lo sustituye por actor actual. La segregación de ejecutar pago consulta ese campo: ver [mantenimiento](../maintenance.md), no documentarlo como atribución perfecta de último conformador.

## Consultar/editar

Lista/búsqueda/paginación GET, detalle GET. PATCH requiere ADMIN, sin captura vinculada y sin conformidad bloqueante; UI puede ofrecerlo a PARTNER pero recibe 403. Reemplaza contenido y recalcula alertas según handler.

## Resolver y eliminar

Resolver incidencia por G con motivo 3–500 → limpia alertas/audita; workflow DRAFT salvo paymentStatus PAGADA, entonces CONFIRMED. No modifica importes/pagos.

Borrar por G, sin captura vinculada ni aplicaciones/pagos: libera albaranes, borra cascadas/audita; después intenta quitar archivos Storage. Error externo puede dejar residuo aunque transacción DB ya haya terminado. Confirmación cancelada no escribe.

## Enlaces y pagos

Vincular captura existente exige NIF **y** número; otro circuito crea factura desde albaranes. [Gestoría](accounting.md). Solo factura operativa conformada es documento para [pago](payments.md); una captura aislada no lo es.

[API](../api/accounting.md) · [Adjuntos](../integrations.md).
