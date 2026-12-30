# Métricas y archivos exportados

## Dashboard operativo

Mes/año → GET dashboard G. Suma ingresos de Shift y gastos de turno legacy/actuales no VOID, incluye abiertos. No incorpora todos los gastos extra ni facturas del circuito de pagos. «Beneficio» = ingresos declarados − esos gastos, **no resultado contable integral**.

CSV turnos/gastos se genera con arrays del payload en navegador; no vuelve a consultar. Error de lectura puede dejar datos previos, por eso periodo de selección no prueba frescura si hubo fallo.

## Venta teórica frente a real

GET venta-inventario: último conteo en mes y anterior, recepciones entre conteos, solo productos vendibles configurados. `(anterior + recibido − actual)/factorVenta`, recortado a cero, × PVP sin IVA.

Real usa netSales de tickets en turnos cerrados del mes. Falta de conteos/configuración/cierres → INCOMPLETE/advertencias. No integra ledger de producción/mermas. Ventana entre conteos puede diferir del mes de tickets; la diferencia no prueba faltante físico.

## XLSX operativo

Dashboard → GET `/api/dashboard/export-gestoria?month&year`, G → [accounting-export](../../src/lib/accounting-export.ts).

- Facturas por **issueDate**, workflow CONFIRMED/PARTIALLY_CONFIRMED/VOID.
- Gastos actuales por **accrualDate**, REGISTERED/PAID/CLOSED y estados históricos PENDING_AUTHORIZATION/AUTHORIZED tratados como registrados; no exige aprobarlos para exportar. Excluye borradores/rechazos/anulados, sin reescribirlos.
- Legacy por fecha del turno.
- Aplicaciones de pagos VOID excluidas al determinar forma de pago.
- Factura con captura se etiqueta «FACTURA OPERATIVA + GESTORÍA», sin una segunda fila de captura.

`buildAccountingRows`/`buildAccountingWorkbook` generan hoja «Gastos y Compras Fans», columnas fiscales y totales. No envían a asesoría ni a ERP. Errores HTTP/descarga visibles; exporting bloquea repetir. No modifica documentos.

## XLSX de capturas

Gestoría → rango from/to de fechas reales → GET export G. Filtra **createdAt** de captura en rango inclusivo por días UTC, no fecha del documento; excluye inventoryInvoiceId no nulo. Ordena por fecha documental/creación y genera XLSX con bases/cuotas/IRPF.

**Advertencia de cobertura**: una captura vinculada a factura DRAFT/ISSUE queda excluida de exportación de capturas y no cumple filtros de la operativa. «Una sola vez» no significa que siempre aparezca: revisar estados antes de presentar exportación completa.

## CSV adicionales

- Encargos: OrderFilters exporta `orders` recibidos, puede ser subconjunto filtrado; no todo el histórico.
- Efectivo: periodo visible y destinos actuales.
- Tickets: ShiftTicketsPanel convierte datos del GET mensual, no imágenes ni OCR bruto.

[csv.ts](../../src/lib/csv.ts) escapa comas/comillas/saltos y genera Blob/descarga; **no neutraliza fórmulas de hoja de cálculo** en texto de usuarios. No escribe archivo persistente de aplicación ni realiza integración externa. Cancelar descarga del navegador no revierte datos porque estas acciones no los modifican.

[API inventario/dashboard](../api/inventory.md) · [API export capturas](../api/payments.md).
