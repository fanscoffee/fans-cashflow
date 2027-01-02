# API — turnos, fondo y efectivo

9 archivos. [Flujo](../flows/shifts-fund.md) · [convenciones](README.md).

| URL | Métodos / acceso | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/shifts` | GET, POST S no BAKERY | GET gestores lista amplia; EMPLOYEE propio abierto + último cerrado. POST fecha/franja, calcula apertura, valida un abierto global y único fecha/franja, crea turno | [route](../../src/app/api/shifts/route.ts) |
| `/api/shifts/[shiftId]` | PATCH S + rol/propiedad/acción | Ingresos no negativos; cerrar con `close` + operationalReview o noInformation; reabrir solo PARTNER y último. Lock fondo, recalcula cierre, ticket/revisión en transacción | [route](../../src/app/api/shifts/[shiftId]/route.ts) |
| `/api/shifts/[shiftId]/expenses` | POST, PATCH, DELETE | POST **410** retirado. PATCH `{expenseId,supplier,amount}`, DELETE `{expenseId}`; permisos/turno abierto; modifica Expense legacy y fondo | [route](../../src/app/api/shifts/[shiftId]/expenses/route.ts) |
| `/api/shifts/[shiftId]/gastos` | GET, POST S + turno/propiedad | GET categorías/acreedores válidos; POST gasto actual forzado cafetería/sin justificante, devuelve REGISTERED sin aprobación y recalcula fondo | [route](../../src/app/api/shifts/[shiftId]/gastos/route.ts) |
| `/api/fund` | GET S no BAKERY | Fondo disponible consistente: saldo del abierto o último cierre + depósitos no incorporados + rectificaciones pendientes. Sin escribir, no expone motivos/historial a empleados | [route](../../src/app/api/fund/route.ts) |
| `/api/fund-additions` | GET, POST G | GET array con importe efectivo `amount`, `originalAmount`, `revision`, historial `corrections` con actor/fecha/motivo; privado/no-store. POST mantiene depósito positivo/descripción y ajuste del abierto bajo lock | [route](../../src/app/api/fund-additions/route.ts) |
| `/api/fund-additions/[additionId]` | GET, PATCH G | GET `?amount=` revisa sin escribir; PATCH confirma rectificación versionada y su impacto, sin alterar depósito original ni cierres anteriores | [route](../../src/app/api/fund-additions/[additionId]/route.ts) |
| `/api/cash-tracking` | GET, PATCH G | GET month/year, turnos y destino; PATCH `{shiftId,destination}`, upsert clasificación. No ingresa dinero al fondo ni al banco | [route](../../src/app/api/cash-tracking/route.ts) |
| `/api/dashboard` | GET G | month/year válidos, default actual; ingresos de turnos (incluye abiertos), caja histórica, gastos corrientes por devengo con/sin turno y todas las capturas de Gestoría por fecha documental. Calendario completo UTC, desglose mensual/diario y CSV coherentes; aliases conservados, privado/no-store. Sin escrituras | [route](../../src/app/api/dashboard/route.ts) |

Turnos usan Decimal para dinero y strings históricos para franja/estado. Ticket inicial exige fechas Europe/Madrid consistentes; foto no enviada al servidor. El fondo conserva su cálculo previo; **dashboard** filtra gastos corrientes REGISTERED/PAID/CLOSED y pendientes/autorizados históricos, excluyendo borradores/rechazados/anulados. No cambia estados. Lectura de dashboard no sustituye exportación contable. [Datos](../data-model.md).

**Dashboard, 02-01-2027:** `expenseSources: {name,total}[]` desglosa caja histórica/corrientes/Gestoría; cada elemento de `dailyData` añade `date` ISO de día, `operatingExpenses` y `accountingExpenses`, conservando `expenses` como suma y aliases españoles. `exportExpenses` añade `origen`/`factura` e incluye las mismas fuentes del total. Importes de Gestoría calculados igual que su listado, con todos los IVAs y menos IRPF; sin filtros de vínculo/validación ni lectura de Invoice/Payment. Céntimos para agregación consistente. 401/403 sesión/rol, 400 periodo, 500 genérico si falla una fuente (sin respuesta parcial). [Reglas y límites](../flows/exports.md#dashboard-operativo).

## Rectificación de aportaciones

- GET individual devuelve `{additionId, revision, previousAmount, amount, difference, fund, resultingFund, openShift:{id,date,shift}|null}`. Importe nuevo positivo y acotado a Decimal(10,2), sin redondear inputs con más de dos decimales; no admite importe igual al actual. Consulta con `RepeatableRead`, no crea ajustes.
- PATCH estricto `{amount, reason, expectedRevision, expectedAmount, expectedImpact:{openShiftId:string|null, fund:number}}`. Motivo 3–500 caracteres, cuerpo hasta 5.000 caracteres. Actor siempre de sesión. Requiere revisión e impacto obtenidos del GET; campos ajenos se rechazan.
- Bajo lock fondo, comprueba revisión/importe/turno/fondo; cambio da 409 y no aplica ajuste. Inserta corrección con revisión siguiente, diferencia Decimal y auditoría. Con abierto ajusta solo apertura/final; sin abierto queda pendiente y ya cuenta como saldo disponible. Devuelve preview actualizado con `revision` nueva y `correctionId`.
- GET/POST/PATCH individuales y lista respetan G; EMPLOYEE/BAKERY no pueden revisar ni corregir, incluso el propio depósito. No hay excepción por nombre, cambio de rol ni permiso de pago nuevo.
- 400 formato/no-op/límite, 403 permiso, 404 depósito ausente, 409 revisión o impacto cambiados, 413 cuerpo excesivo, 503 tabla/columna ausente, 500 fallo interno/auditoría. Respuestas individuales privadas con `no-store`; sin datos internos de conexión.
- Apertura/reapertura incorpora rectificaciones pendientes y vincula su `appliedShiftId` atómicamente bajo el mismo lock. GET fondo y nuevas aperturas no vuelven a sumarlas una vez incorporadas. El importe original del depósito no se sobrescribe.

Requiere la nueva migración de rectificaciones, **aplicada y verificada con autorización el 31-12-2026 en la base configurada**: 47 completas, 0 pendientes/fallidas, checksums correctos; RLS/grants/constraints/índices y SELECT `LIMIT 0` verificados por ambas conexiones sin filas financieras. Código aún local, sin commit/push/despliegue; otros destinos requieren su propia migración. [Activación y conservación de históricos](../flows/shifts-fund.md#activación-de-rectificaciones).
