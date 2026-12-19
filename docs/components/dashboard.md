# Dashboard y Card

Fuente: [`dashboard.tsx`](../../src/components/dashboard.tsx). Cliente sin props en `/socio`; sesión/roles, Recharts, CSV, SalesInventoryDashboard.

Estado: payload/loading, mes/año, exportando/error XLSX. Efecto GET dashboard por periodo. Fallos de esta lectura se silencian: puede mostrar «No hay datos» o datos previos, no error explícito.

Acciones: select mes/año recarga; exportar turnos/gastos usa arrays del payload y CSV local; exportar gestoría hace GET export-gestoria y descarga blob XLSX con mensaje de error/disabled mientras genera. Solo gestores ven exportaciones.

Acepta aliases legacy (`summary/resumen`, campos diarios) para renderizar KPIs y gráficos; esto no modifica DB. Las métricas no son contabilidad integral. Selects con aria-label; gráficos no equivalen a tabla accesible completa.

## Card

Props `label:string`, `value:string`, `color?:string`; KPI estático, sin estado/efectos/acciones.

[Exportaciones y métricas](../flows/exports.md).
