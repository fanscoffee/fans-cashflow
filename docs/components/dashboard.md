# Dashboard y Card

Fuente: [`dashboard.tsx`](../../src/components/dashboard.tsx). Cliente sin props en `/socio`; sesión/roles, Recharts, CSV, SalesInventoryDashboard.

Estado: payload/loading/error de lectura, mes/año, exportando/error XLSX. Efecto GET dashboard por periodo con AbortController; limpia el payload al cambiar, cancela/ignora respuestas anteriores y muestra error si falla. Filtros siguen visibles durante carga/error y permiten recuperarse; no muestra/exporta el mes previo bajo otro filtro.

Acciones: select mes/año recarga; exportar turnos/gastos usa arrays del payload y CSV local; exportar gestoría hace GET export-gestoria y descarga blob XLSX con mensaje de error/disabled mientras genera. Solo gestores ven exportaciones.

**02-01-2027:** tarjetas y gráficos incorporan todas las capturas de Gestoría del mes, adicionales a Gastos corrientes según confirmación expresa. Incluye gastos sin turno. Gráfico mensual `expenseSources` (caja histórica, corrientes, Gestoría) con importes textuales; diario apila `operatingExpenses` + `accountingExpenses` frente a ingresos, sin sumar también `expenses`. Calendario completo, días sin turno incluidos. Tabla «Gastos por proveedor o categoría» con todas las fuentes.

KPI «Resultado del mes» sustituye «Beneficio Neto» y explicita alcance: total documental de Gestoría con IVA y descontando IRPF, no beneficio fiscal ni saldo bancario. No ordena pagos ni modifica el fondo.

Acepta aliases legacy (`summary/resumen`, campos diarios) y respuestas sin el nuevo desglose; en ese caso el gasto diario anterior se interpreta como operativo. Exportar Gastos conserva CSV y añade facturas/caja/extra con origen/referencia; Exportar Turnos sigue siendo caja y el XLSX conserva sus filtros anteriores. Selects con aria-label y desglose textual accesible; gráficos no equivalen a una tabla completa de movimientos.

## Card

Props `label:string`, `value:string`, `color?:string`; KPI estático, sin estado/efectos/acciones.

[Exportaciones y métricas](../flows/exports.md).
