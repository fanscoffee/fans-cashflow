# API — turnos, fondo y efectivo

8 archivos. [Flujo](../flows/shifts-fund.md) · [convenciones](README.md).

| URL | Métodos / acceso | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/shifts` | GET, POST S no BAKERY | GET gestores lista amplia; EMPLOYEE propio abierto + último cerrado. POST fecha/franja, calcula apertura, valida un abierto global y único fecha/franja, crea turno | [route](../../src/app/api/shifts/route.ts) |
| `/api/shifts/[shiftId]` | PATCH S + rol/propiedad/acción | Ingresos no negativos; cerrar con `close` + operationalReview o noInformation; reabrir solo PARTNER y último. Lock fondo, recalcula cierre, ticket/revisión en transacción | [route](../../src/app/api/shifts/[shiftId]/route.ts) |
| `/api/shifts/[shiftId]/expenses` | POST, PATCH, DELETE | POST **410** retirado. PATCH `{expenseId,supplier,amount}`, DELETE `{expenseId}`; permisos/turno abierto; modifica Expense legacy y fondo | [route](../../src/app/api/shifts/[shiftId]/expenses/route.ts) |
| `/api/shifts/[shiftId]/gastos` | GET, POST S + turno/propiedad | GET categorías/acreedores válidos; POST gasto actual forzado cafetería/sin justificante, devuelve REGISTERED sin aprobación y recalcula fondo | [route](../../src/app/api/shifts/[shiftId]/gastos/route.ts) |
| `/api/fund` | GET S no BAKERY | `calculateFund`, devuelve fondo calculado; sin escritura de aportación | [route](../../src/app/api/fund/route.ts) |
| `/api/fund-additions` | GET, POST G | Lista; POST importe positivo/descripción, crea aportación y ajusta fondos del abierto bajo lock | [route](../../src/app/api/fund-additions/route.ts) |
| `/api/cash-tracking` | GET, PATCH G | GET month/year, turnos y destino; PATCH `{shiftId,destination}`, upsert clasificación. No ingresa dinero al fondo ni al banco | [route](../../src/app/api/cash-tracking/route.ts) |
| `/api/dashboard` | GET G | month/year válidos, default periodo actual; agregados/arrays CSV con compatibilidad de claves. Cuenta turnos abiertos también | [route](../../src/app/api/dashboard/route.ts) |

Turnos usan Decimal para dinero y strings históricos para franja/estado. Ticket inicial exige fechas Europe/Madrid consistentes; foto no enviada al servidor. Gastos corrientes anulados se excluyen, pendientes/rechazados no. Lectura de dashboard no sustituye exportación contable. [Datos](../data-model.md).
