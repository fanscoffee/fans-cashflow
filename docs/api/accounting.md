# API — facturas y gestoría

14 archivos. [Facturas](../flows/invoices.md) · [gestoría](../flows/accounting.md) · [convenciones](README.md).

| URL | Métodos / acceso | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/inventario/facturas` | GET, POST G | Lista paginada/búsqueda; alta fiscal/líneas/impuestos/recepciones, alertas, DRAFT aunque status legacy CONFIRMADA | [route](../../src/app/api/inventario/facturas/route.ts) |
| `/api/inventario/facturas/[id]` | GET G, PATCH A, DELETE G | Detalle; editar solo sin vínculo/conformidad; borrar sin vínculo/pagos libera albaranes, audita y limpia archivos tras commit | [route](../../src/app/api/inventario/facturas/[id]/route.ts) |
| `/api/inventario/facturas/albaranes` | GET G | supplierId e invoiceId opcional → libres/compatibles para formulario | [route](../../src/app/api/inventario/facturas/albaranes/route.ts) |
| `/api/inventario/facturas/productos` | GET G | Productos para líneas del formulario, sin alta implícita | [route](../../src/app/api/inventario/facturas/productos/route.ts) |
| `/api/inventario/facturas/[id]/conformar` | PATCH AUTHORIZE | Entidad/importes conformado-retenido/motivo/referencia, periodo abierto y adjunto; workflow CONFIRMED/PARTIALLY_CONFIRMED | [route](../../src/app/api/inventario/facturas/[id]/conformar/route.ts) |
| `/api/inventario/facturas/[id]/resolver-incidencia` | PATCH G | Motivo 3–500, limpia alertas/audita; DRAFT o CONFIRMED si PAGADA, no toca importes/pagos | [route](../../src/app/api/inventario/facturas/[id]/resolver-incidencia/route.ts) |
| `/api/inventario/facturas/[id]/captura` | POST G | accountingInvoiceId; NIF **y** número coincidentes, ambos libres; enlaza sin crear/conformar/pagar | [route](../../src/app/api/inventario/facturas/[id]/captura/route.ts) |
| `/api/gestoria/facturas` | GET, POST G | Filtros/búsqueda/paginación; alta captura, totales recalculados, OCR/alertas/duplicados, sin archivo | [route](../../src/app/api/gestoria/facturas/route.ts) |
| `/api/gestoria/facturas/[id]` | GET, PATCH, DELETE G | Detalle; actualizar/borrar bloqueado si vinculada; impuestos recalculados al editar | [route](../../src/app/api/gestoria/facturas/[id]/route.ts) |
| `/api/gestoria/facturas/[id]/sugerencias` | GET G, **puede escribir** | Sin query resuelve por NIF/guardado/nombre exacto único; `supplierId` opcional (alias proveedorId) consulta manual sin persistir elección/estado. Incluye catálogo para selección. Solo consulta albaranes libres; identidad fiscal se verifica al vincular | [route](../../src/app/api/gestoria/facturas/[id]/sugerencias/route.ts) |
| `/api/gestoria/facturas/[id]/vincular` | POST G | receiptIds/supplierId/entity/includeTransport/providerExceptionReason; locks, **nueva factura**, enlaces y auditoría; misma selección ya vinculada idempotente | [route](../../src/app/api/gestoria/facturas/[id]/vincular/route.ts) |
| `/api/gestoria/facturas/[id]/vinculo` | DELETE G | `{reason}` obligatorio; quita vínculo/libera albaranes, conserva factura/workflow/importes/pagos y audita | [route](../../src/app/api/gestoria/facturas/[id]/vinculo/route.ts) |
| `/api/gestoria/proveedores` | GET G | Búsqueda proveedor para captura, sin exponer banco ni crear maestro automáticamente | [route](../../src/app/api/gestoria/proveedores/route.ts) |
| `/api/gestoria/tickets` | GET G | month/year validado → tickets confirmados para listado/CSV | [route](../../src/app/api/gestoria/tickets/route.ts) |

La ruta adicional `/api/gestoria/export` se incluye en [pagos/exportaciones](payments.md) para mantener inventario por archivo sin duplicar filas. Es solo agrupación documental.

Los importes de captura no se deben trasladar sin revisar a totales de albarán. [accounting-invoices](../../src/lib/accounting-invoices.ts), [accounting-reconciliation](../../src/lib/accounting-reconciliation.ts), [invoices](../../src/lib/invoices.ts).
