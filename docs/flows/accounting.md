# Capturas de gestoría y vinculación documental

## Crear o editar captura

ADMIN/PARTNER → AccountingPanel → OCR/manual → AccountingInvoiceForm. Selección de proveedor es ayuda; OCR propone, usuario corrige. POST/PATCH captura → [accounting-invoices](../../src/lib/accounting-invoices.ts) recalcula bases/cuotas/IRPF/total, guarda AccountingInvoice, origen/ocrText/alertas.

No guarda original ni crea Invoice pagable. NIF+número duplicados alertan, no unicidad/fusión. Captura vinculada bloquea edición/borrado. Éxito cierra/recarga; error conserva formulario; cancelar antes de guardar no escribe.

## Abrir sugerencias

Revisar captura → GET sugerencias → [accounting-reconciliation](../../src/lib/accounting-reconciliation.ts), proveedores por identidad y albaranes/candidatos/puntuaciones.

**Puede persistir supplierId y estado SUGGESTED/NOT_APPLICABLE al abrir**, aunque no cree vínculo. Volver sin confirmar no revierte esa actualización. Inferir «GET inocuo» sería incorrecto.

La selección inicial consulta por NIF, proveedor guardado o coincidencia única de nombre exacto normalizado. Esta última solo permite revisar albaranes: no acredita identidad fiscal ni guarda una asociación automática.

Cambiar proveedor consulta de nuevo las sugerencias con `supplierId`, limpia la selección de albaranes y el motivo de excepción anteriores, y cancela respuestas obsoletas. «Actualizar sugerencias» conserva el proveedor elegido. La consulta explícita de un proveedor no persiste su elección; el vínculo sigue exigiendo comprobación del NIF o motivo de excepción. Si no se puede resolver proveedor, se solicita seleccionarlo en vez de afirmar que no hay albaranes.

## Captura + albaranes → nueva factura

Seleccionar proveedor/albaranes/entidad/transporte y motivo de excepción fiscal cuando proceda → confirmar → POST vincular.

Servidor bloquea captura/albaranes, verifica disponibilidad, identidad fiscal y tipo; agrupa producto de catálogo, mantiene genéricos separados y transporte como cargo. Crea **nueva Invoice**, líneas/impuestos, une albaranes y captura y audita. Queda DRAFT/ISSUE según alertas, no conformada ni pagada.

Si ya existe factura con esa combinación proveedor/serie/número, devuelve conflicto: no la completa. Repetir misma selección ya vinculada es idempotente; selección distinta/conflicto no lo es. Error mantiene panel, usuario debe comprobar vínculo antes de repetir.

## Factura existente + captura

Desde factura → AccountingCaptureLinkPanel carga factura y primeras 100 capturas. UI propone por NIF **o** número; servidor POST factura/captura exige **ambos** normalizados, tipo mercancía y recursos libres. Solo enlaza/audita, no vuelve a construir ni conformar.

Limitación de lista: un candidato válido fuera de primeras 100 no aparecerá. No cambiar criterio fiscal para forzar selector.

## Desvincular y resolver

ADMIN **y PARTNER** → motivo + confirmación → DELETE vinculo en transacción. Libera albaranes/quita vínculo contable y conserva factura/importes/workflow/pagos, registra auditoría. Luego resolver incidencia es otra acción explícita; no suponer que desvincular «anula».

## Exportar

Rango en gestoría filtra **fecha de creación de captura**, no necesariamente fecha de factura. Excluye vinculadas. Operativa exporta facturas en estados concretos, por lo que un vínculo DRAFT puede quedar fuera de ambos; ver [exports](exports.md).

[API](../api/accounting.md) · [manual corregido](../manual-usuario-recepciones-facturas.md).
