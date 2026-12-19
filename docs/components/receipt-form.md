# ReceiptForm

Fuente: [`inventory/receipt-form.tsx`](../../src/components/inventory/receipt-form.tsx). Cliente. Props `onSubmit(data:ReceiptFormValues):Promise<void>`, `onCancel`, `saving`, `initialValues?`.

RHF + field array/Zod. Estado proveedores/catálogo; OCR progreso/error/advertencias/no asociados/revisión/líneas pendientes/detalles/impuestos/transporte bruto/total. Efectos cargan proveedores y productos del seleccionado con abort.

| Control | Efecto / validación |
|---|---|
| Proveedor | Carga comprables asociados; cambiar ajusta líneas y selección |
| Foto/PDF | OCR local + parser; busca proveedor/productos, muestra no asociados y desglose; original no persiste |
| Añadir/quitar línea | Estado RHF; catálogo mediante ProductCombobox o genérico con descripción/IVA |
| Cantidad/precio/envases/lote/caducidad | Precio sin IVA; envases informativo para peso; recalcula ReceiptAmountsSummary |
| Revisar importación | Debe resolver líneas, IVA/diferencias y revisión antes de submit |
| Registrar/guardar | `handleFormSubmit` valida/coacciona y callback padre; no fetch de escritura propio |
| Cancelar | Callback, sin rollback de otras operaciones |

Código/fecha/proveedor/líneas obligatorios. OCR no concede permisos ni guarda stock. Errores por campo, OCR y padre; saving bloquea envío. Busca proveedores con límites de lista, no asumir catálogo remoto completo en memoria. [Recepciones](../flows/receipts.md).
