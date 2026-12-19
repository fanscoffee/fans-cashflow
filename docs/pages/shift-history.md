# `/socio/historial-turnos`

Fuente: [`socio/historial-turnos/page.tsx`](../../src/app/(dashboard)/socio/historial-turnos/page.tsx). Cliente; carga GET shifts cuando sesión está autenticada.

Estado: listado/loading, rango fechas, franja, estado, persona y página. Controles filtran localmente y reinician página; «Limpiar» resetea filtros y «Cargar más» revela bloques acumulados de 10; muestra ingresos, gastos, fondos y autor. No contiene edición/reapertura ni peticiones de mutación.

Lectura de gestores; el alcance real proviene de GET shifts. Fallo de carga no tiene un circuito de error tan completo como las mutaciones de empleado. Etiquetas de filtros y columnas son presentación, no reglas de persistencia. [Turnos](../flows/shifts-fund.md).
