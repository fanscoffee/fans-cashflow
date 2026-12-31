# InvoiceForm e Input

Fuente: [`inventory/invoice-form.tsx`](../../src/components/inventory/invoice-form.tsx). Cliente de InvoicesPanel.

Props `initialValues?:InvoiceFormData`, `invoiceId?`, `onCancel`, `onSubmit(data):Promise<boolean>`, `saving`.

Estado datos, proveedores/productos/albaranes, OCR estado/error/documentRead; refs input/archivo. Efectos cargan proveedores y productos y albaranes por proveedor/factura. UI no garantiza carga de todos los proveedores si la API limita `pageSize`.

Acciones: foto/PDF → OCR local/parser; editar campos fiscales/entidad/tipo; añadir/quitar líneas PRODUCTO/PRODUCTO_GENERICO/CARGO e impuestos; seleccionar albaranes; adjuntar archivo; introducir conformado/retenido/motivo; guardar valida faltantes y enfoca primero; cancelar callback. No realiza fetch de escritura: padre serializa datos y sube archivo aparte.

Alertas OCR y requeridos visibles; `documentRead` no significa adjunto subido. Valores recibidos y cálculo fiscal no deben confundirse con conformidad. Sin mecanismo transaccional UI de rollback.

Registro de pagos de facturas retirado: sin campos Fecha pago/Importe pagado ni envío de estado financiero; OCR no extrae fecha de pago. «Forma de pago (documento)» conserva el texto del original como metadato, no genera pagos ni salidas. Los históricos no se precargan como datos editables. [Alcance](../flows/payments.md#pagos-de-facturas-retirados).

## Input

Props `id?`, `label`, `value:string`, `onChange(string)`, `type="text"`, `required=false`, `error=false`. Campo controlado con etiqueta y estilo error; sin estado/HTTP/efectos. Distinto del Input contable, que admite readOnly/min/max.

[Facturas](../flows/invoices.md).
