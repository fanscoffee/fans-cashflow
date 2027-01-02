# API — facturas y gestoría

14 archivos. [Facturas](../flows/invoices.md) · [gestoría](../flows/accounting.md) · [convenciones](README.md).

| URL | Métodos / acceso | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/inventario/facturas` | GET, POST G | Lista paginada/búsqueda; alta fiscal/líneas/impuestos/recepciones, alertas, DRAFT aunque status legacy CONFIRMADA | [route](../../src/app/api/inventario/facturas/route.ts) |
| `/api/inventario/facturas/[id]` | GET G, PATCH A, DELETE G | Detalle privado sin caché con `permissions.canValidate/canUploadAttachment` según AUTHORIZE/REGISTER y entidad; editar solo sin vínculo/conformidad; borrar sin vínculo/pagos libera albaranes, audita y limpia archivos tras commit | [route](../../src/app/api/inventario/facturas/[id]/route.ts) |
| `/api/inventario/facturas/albaranes` | GET G | supplierId e invoiceId opcional → libres/compatibles para formulario | [route](../../src/app/api/inventario/facturas/albaranes/route.ts) |
| `/api/inventario/facturas/productos` | GET G | Productos para líneas del formulario, sin alta implícita | [route](../../src/app/api/inventario/facturas/productos/route.ts) |
| `/api/inventario/facturas/[id]/conformar` | PATCH G + AUTHORIZE | Entidad/importes conformado-retenido/motivo/referencia, `updatedAt?`; periodo abierto/adjunto, DRAFT/IN_REVIEW/ISSUE. CAS estado+versión, 409 INVOICE_CHANGED si obsoleto; workflow CONFIRMED/PARTIALLY_CONFIRMED y validador/fecha/auditoría, sin pago | [route](../../src/app/api/inventario/facturas/[id]/conformar/route.ts) |
| `/api/inventario/facturas/[id]/resolver-incidencia` | PATCH G | Motivo 3–500, limpia alertas/audita; DRAFT o CONFIRMED si PAGADA, no toca importes/pagos | [route](../../src/app/api/inventario/facturas/[id]/resolver-incidencia/route.ts) |
| `/api/inventario/facturas/[id]/captura` | POST G | accountingInvoiceId; NIF **y** número coincidentes, ambos libres; enlaza sin crear/conformar/pagar | [route](../../src/app/api/inventario/facturas/[id]/captura/route.ts) |
| `/api/gestoria/facturas` | GET, POST G | Filtros/búsqueda/paginación; alta captura, totales recalculados, OCR/alertas, sin archivo; POST exige revisión explícita si duplica captura (409) | [route](../../src/app/api/gestoria/facturas/route.ts) |
| `/api/gestoria/facturas/[id]` | GET, PATCH, DELETE G | Detalle; actualizar/borrar bloqueado si vinculada; PATCH recalcula impuestos y comprueba duplicados excluyendo su ID | [route](../../src/app/api/gestoria/facturas/[id]/route.ts) |
| `/api/gestoria/facturas/[id]/sugerencias` | GET G, **puede escribir** | Sin query resuelve por NIF/guardado/nombre exacto único; `supplierId` opcional (alias proveedorId) consulta manual sin persistir elección/estado. Incluye catálogo para selección. Solo consulta albaranes libres; identidad fiscal se verifica al vincular | [route](../../src/app/api/gestoria/facturas/[id]/sugerencias/route.ts) |
| `/api/gestoria/facturas/[id]/vincular` | POST G | receiptIds/supplierId/entity/includeTransport/providerExceptionReason; locks, **nueva factura**, enlaces y auditoría; misma selección ya vinculada idempotente | [route](../../src/app/api/gestoria/facturas/[id]/vincular/route.ts) |
| `/api/gestoria/facturas/[id]/vinculo` | DELETE G | `{reason}` obligatorio; quita vínculo/libera albaranes, conserva factura/workflow/importes/pagos y audita | [route](../../src/app/api/gestoria/facturas/[id]/vinculo/route.ts) |
| `/api/gestoria/proveedores` | GET G | Búsqueda proveedor para captura, sin exponer banco ni crear maestro automáticamente | [route](../../src/app/api/gestoria/proveedores/route.ts) |
| `/api/gestoria/tickets` | GET G | month/year validado → tickets confirmados para listado/CSV | [route](../../src/app/api/gestoria/tickets/route.ts) |

La ruta adicional `/api/gestoria/export` se incluye en [pagos/exportaciones](payments.md) para mantener inventario por archivo sin duplicar filas. Es solo agrupación documental.

Los importes de captura no se deben trasladar sin revisar a totales de albarán. [accounting-invoices](../../src/lib/accounting-invoices.ts), [accounting-reconciliation](../../src/lib/accounting-reconciliation.ts), [invoices](../../src/lib/invoices.ts).

**Dashboard, decisión del 02-01-2027:** toda captura de Gestoría cuenta como gasto del mes de `date`, vinculada o no y sin exigir conformidad. El usuario confirma que es adicional a Gastos corrientes; ambos se suman, pero no se consulta/suma además la Invoice operativa. Usa el mismo cálculo fiscal del listado, sin modificar captura/vínculo/pago. [Flujo y límites](../flows/exports.md#dashboard-operativo).

La sección de detalles al vincular consume `capture.date/concept/source/entity/documentType/paymentMethod/createdAt`, bases/cuotas estándar, `otherVatTaxes`, IRPF y totales **ya devueltos** por GET sugerencias. Sin ampliar consulta, respuesta, permisos ni contrato de escritura: solo se muestran en UI. `date`/`createdAt` llegan como ISO y los Decimal estándar como números; cuotas/totales se presentan guardados, no recalculados. El GET sin proveedor explícito conserva sus posibles actualizaciones auxiliares. [Flujo](../flows/accounting.md#abrir-sugerencias).

**Pagos de facturas retirados:** POST/PATCH de factura operativa no permiten registrar importe pagado positivo, fecha de pago no vacía ni estado de pago distinto de PENDIENTE (400). Se toleran defaults antiguos vacíos/cero/null; alta deja fecha/importe nulos y PATCH no escribe estado/fecha/importe, conservando el historial. Conformidad, adjuntos, vínculos y protección frente a borrar facturas con pagos se mantienen. No se modifica la captura AccountingInvoice ni se borran pagos existentes. [Flujo](../flows/payments.md#pagos-de-facturas-retirados).

**Validación desde detalle:** usa el endpoint conformar existente, también con captura vinculada; no exige PATCH de edición ni borra vínculos. `updatedAt` opcional para clientes anteriores, obligatorio en la nueva UI. El servidor guarda el usuario autenticado y fecha real de conformidad, no un actor enviado por el cliente; auditoría transaccional incluye antes/después. GET aporta permisos, pero cada escritura revalida los suyos. [Flujo](../flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).

## Confirmación de posibles capturas duplicadas

POST/PATCH aceptan `confirmedDuplicateIds?: string[]` (por defecto `[]`, máximo 500 IDs no vacíos). Sin confirmación de todas las coincidencias devuelven 409 con `error`, `code: "ACCOUNTING_DUPLICATE"` y `duplicates` no vacío.

Cada coincidencia incluye `id`, `invoiceNumber`, `supplierOrCreditor`, `date` ISO, `invoiceTotal` numérico, `createdAt` ISO y `createdBy: {name,email} | null`.

La consulta toma el NIF normalizado persistido y compara número normalizado sin separadores; no acota por autor, fecha/importe, entidad o año. Reenviar IDs equivale a una confirmación explícita de un gestor autenticado, no concede permisos nuevos. Los IDs no se persisten en el documento; se conserva la alerta textual al guardar deliberadamente un duplicado. Nuevas coincidencias requieren otra revisión.

La comprobación/guardado comparte bloqueo asesor por identidad, dentro de una transacción `ReadCommitted`; PATCH también bloquea la fila antes de revisar su vínculo. No se añade UNIQUE ni migración. La falta de NIF/número impide este cotejo y no bloquea la captura incompleta. Coincidencias únicamente con factura operativa siguen siendo alertas informativas. [Flujo y límites](../flows/accounting.md).
