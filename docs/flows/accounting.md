# Capturas de gestoría y vinculación documental

## Crear o editar captura

ADMIN/PARTNER → AccountingPanel → OCR/manual → AccountingInvoiceForm. Selección de proveedor es ayuda; OCR propone, usuario corrige. POST/PATCH captura → [accounting-invoices](../../src/lib/accounting-invoices.ts) recalcula bases/cuotas/IRPF/total, guarda AccountingInvoice, origen/ocrText/alertas.

No guarda original ni crea Invoice pagable. Captura vinculada bloquea edición/borrado. Éxito cierra/recarga; error conserva formulario; cancelar antes de guardar no escribe.

### Aviso de duplicado antes de guardar

POST y PATCH comparten [accounting-invoice-duplicates](../../src/lib/accounting-invoice-duplicates.ts). Con NIF y número comparables:

1. Bloqueo asesor de transacción por NIF/referencia normalizados, con aislamiento `ReadCommitted`.
2. Consulta de capturas del mismo NIF persistido normalizado; compara referencias ignorando mayúsculas, espacios y separadores. En edición excluye la propia captura. No filtra por socio, entidad, año, fecha o importe.
3. Si hay coincidencias no confirmadas, responde **409 `ACCOUNTING_DUPLICATE`**, con número/proveedor/fecha/total/fecha de subida y autor. **No crea ni actualiza** la captura.
4. El formulario conserva datos y enfoca el aviso. Permite revisar la captura existente en otra pestaña, cancelar o pulsar expresamente «He revisado las coincidencias: guardar de todos modos».
5. Esa acción reenvía `confirmedDuplicateIds`; se consulta de nuevo dentro de la transacción. Si apareció otra coincidencia, se vuelve a avisar. Si todas están confirmadas, guarda con alerta persistida.

Cambiar cualquier dato invalida el aviso para ese formulario; un guardado normal o Enter no confirma duplicados. El bloqueo coordina altas/ediciones de estos endpoints para que dos socios no pasen simultáneamente una comprobación vacía. No es una restricción UNIQUE ni protege escrituras externas que no usen este circuito.

Sin NIF o número comparable se permite guardar con aviso de limitación en UI: no se afirma haber descartado duplicados. El importe/fecha no se usan solos como identidad. Una referencia reutilizada en otro año puede generar aviso y requiere revisión, no borrado automático.

La coincidencia con una **factura operativa** conserva su alerta informativa: es legítimo tener una captura enlazable para ese documento. No se exige la confirmación de duplicado de captura por ese único motivo.

El listado muestra «Posible duplicado» con el texto de las alertas persistidas. No se recalculan todos los históricos ni se marcan retroactivamente las primeras copias; no hay limpieza/fusión/reasignación automática.

## Abrir sugerencias

Revisar captura → GET sugerencias → [accounting-reconciliation](../../src/lib/accounting-reconciliation.ts), proveedores por identidad y albaranes/candidatos/puntuaciones.

**Puede persistir supplierId y estado SUGGESTED/NOT_APPLICABLE al abrir**, aunque no cree vínculo. Volver sin confirmar no revierte esa actualización. Inferir «GET inocuo» sería incorrecto.

La selección inicial consulta por NIF, proveedor guardado o coincidencia única de nombre exacto normalizado. Esta última solo permite revisar albaranes: no acredita identidad fiscal ni guarda una asociación automática.

Cambiar proveedor consulta de nuevo las sugerencias con `supplierId`, limpia la selección de albaranes y el motivo de excepción anteriores, y cancela respuestas obsoletas. «Actualizar sugerencias» conserva el proveedor elegido. La consulta explícita de un proveedor no persiste su elección; el vínculo sigue exigiendo comprobación del NIF o motivo de excepción. Si no se puede resolver proveedor, se solicita seleccionarlo en vez de afirmar que no hay albaranes.

El panel muestra **Detalles de la factura capturada**, solo consulta, usando los campos que ya devuelve sugerencias: fecha de factura/registro, concepto, entidad original, tipo, origen OCR/manual, forma de pago documental, desglose de bases/cuotas (exenta, IVA estándar y otros tipos), IRPF y totales guardados. Los importes no se recalculan a partir de albaranes ni se corrigen las cuotas OCR al mostrarlas. Cambiar selección/transporte/entidad no altera esos datos; la entidad original se distingue del selector de la nueva factura operativa. Respuestas antiguas incompletas no se presentan como ceros o fechas inventados. No se añaden peticiones ni escrituras; el GET conserva sus efectos auxiliares previos. [Componente](../components/accounting-capture-details.md).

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
