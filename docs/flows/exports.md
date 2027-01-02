# Métricas y archivos exportados

## Dashboard operativo

**Decisión del 02-01-2027:** todas las facturas incluidas en Gestoría representan gastos mensuales; el usuario confirma que son **adicionales** a Gastos corrientes. Mes/año → GET dashboard G, con límites UTC `[primer día, primer día siguiente)` para los campos de fecha documental.

- Ingresos: efectivo + Caixa + Santander de Shift por fecha del turno, incluidos abiertos.
- Caja histórica: `Shift.cashExpense` + `Expense` de los turnos del mes, como antes.
- Gastos corrientes: consulta independiente por **accrualDate**, con o sin turno, REGISTERED/PAID/CLOSED y estados anteriores PENDING_AUTHORIZATION/AUTHORIZED. Excluye DRAFT/REJECTED/VOID. No vuelve a sumarlos desde la relación del turno.
- Gestoría: **todas** las AccountingInvoice por **date**, no createdAt, sin filtrar entidad/tipo/origen/estado de conciliación ni exigir vínculo o conformidad. Importe igual al listado de Gestoría: bases + IVA estándar/otros − IRPF mediante `calculateAccountingTotals`; no suma otra vez los impuestos ni usa un total histórico desactualizado.
- No se consulta/suma además Invoice ni Payment: una captura vinculada no genera una segunda fila por su copia operativa. Facturas operativas sin captura quedan fuera de esta métrica. No se infieren duplicados por nombre/importe ni se eliminan capturas confirmadas como duplicadas.

**Resultado del mes** = ingresos declarados − las tres fuentes de gastos, acumuladas en céntimos. La API conserva `netProfit`/aliases históricos, pero UI no lo llama beneficio neto: incluye IVA/retenciones documentales, no acredita fecha de pago, saldo bancario, amortizaciones ni resultado contable/fiscal.

Gráficos: calendario completo y ordenado del mes, también días sin turnos; ingresos frente a gastos apilados (corrientes/caja + Gestoría), desglose mensual por tres orígenes con importes textuales y tabla de proveedor/categoría. Reparto mañana/tarde y venta-inventario conservan sus fuentes, sin asignar facturas a un turno ficticio.

CSV turnos/gastos se genera con arrays del payload en navegador. **Exportar Gastos** usa el mismo detalle que suma el resumen: incluye caja histórica, gastos extra/turno y capturas, con `origen`/`factura` y orden por fecha. **Exportar Turnos** sigue siendo caja por turno; su total incluye cashExpense, legacy y gastos corrientes del periodo asociados al turno, no facturas ni gastos extra.

Ante fallo de cualquier fuente, API devuelve 500 genérico, no un resumen parcial con ceros. UI limpia el periodo anterior, avisa del error y deshabilita CSV; conserva filtros y cancela/ignora respuestas de meses anteriores. Lectura privada/no-store y roles gestores conservados. No escribe datos, pagos, fondo, estados ni vínculos. **El XLSX siguiente mantiene su contrato previo**, no se presenta como réplica del nuevo resumen.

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
