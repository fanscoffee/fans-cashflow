# AccountingInvoiceForm e Input

Fuente: [`accounting/accounting-invoice-form.tsx`](../../src/components/accounting/accounting-invoice-form.tsx). Cliente de AccountingPanel.

Props `initialValues?:AccountingInvoiceFormData`, `onCancel`, `onSubmit(data):Promise<boolean>`, `saving`.

Estado datos/OCR progreso/error/documentRead/submitted/ocrCopied, opciones proveedor/búsqueda/menu/loading. Efecto busca proveedores vía GET gestoria/proveedores con AbortController. No persiste directamente.

Acciones: archivo PDF/imagen → OCR local y parser, corregir fecha/número/proveedor/NIF/concepto/entidad/tipo/pago; seleccionar proveedor; introducir bases 0/21/10/4/2, otros IVA e IRPF; añadir/quitar tipo extra; copiar o consultar texto OCR; guardar valida y llama padre; cancelar. Totales derivados se recalculan, no se acepta total arbitrario como fuente.

Origen MANUAL calcula cuotas; lectura OCR puede conservar valores reconocidos. Guardar captura conserva texto, no archivo. Errores de campo/OCR y saving; datos de proveedor no implican relación confirmada con factura.

## Input

`id?,label,value,onChange,type="text",required=false,error=false,readOnly=false,min=0,max?`. Input controlado etiquetado con límites para número; sin estado ni HTTP. readOnly usado para totales.

[Flujo contable](../flows/accounting.md).
