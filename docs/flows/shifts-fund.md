# Turnos, fondo y clasificación de efectivo

## Apertura

`/empleado` → OpenShiftForm (franja + fecha) → `onSubmitShift` → POST shifts. Sesión no BAKERY, permiso del handler; fecha de empleado readOnly es restricción UI, no una política equivalente de servidor.

En transacción/bloqueo común, calcula fondo, verifica que no haya abierto y fecha/franja no repetida, crea Shift. Índices SQL refuerzan concurrencia. Éxito recarga lista/fondo y muestra mensaje; conflicto/error mantiene formulario. No permite dos cajas abiertas por usuario: la unicidad es global.

## Edición y cierre

ShiftCard copia ingresos y llama `onSave` → PATCH turno. Valores no negativos, propiedad/rol/estado en API. Cancelar descarta copia; UI sale del editor antes de respuesta, limitación.

Cerrar abre ShiftCloseModal → imagen/OCR local → revisión manual de identificación, fechas, importes e impuestos → revisar producción/merma. Submit normal envía close + operationalReview. Servidor interpreta Europe/Madrid, valida temporalidad y observación si diferencias de medios; recalcula fondo, upsert ticket/revisión y cierra en transacción. Foto no se envía.

Alternativa «sin información» requiere confirmación y revisión operativa; conserva importes existentes, cierra sin ticket nuevo. No es lo mismo que ticket de importes cero.

Éxito cierra modal y recarga; fallo deja error/modal. Cancelar antes de submit no escribe. Reabrir → PATCH ABIERTO solo PARTNER y último por creación; conserva revisión, por eso **no permite nueva producción/merma del turno**.

## Gastos y propagación

Gasto corriente usa [flujo pagos](payments.md) y afecta fondo al registrar, no al pagar. Legacy PATCH/DELETE siguen activos con turno abierto, POST retirado 410. ShiftCard no comprueba res.ok de legacy.

Fórmulas/implementación: [fund.ts](../../src/lib/fund.ts), [shift-fund.ts](../../src/lib/shift-fund.ts).

- Final = apertura − legacy − CurrentExpense no VOID.
- No suma ventas ni excluye pendiente/rechazado.
- Recalcular un gasto toma diferencia y la propaga a apertura/final de turnos posteriores por createdAt.

## Aportaciones

`/socio/fondo` → importe >0/descripción → POST fund-additions G. Crea FundAddition; si turno abierto incrementa apertura/final bajo mismo lock. Éxito recarga ambas consultas. Filtros y paginación son locales; no se permite borrar depósitos. Las rectificaciones se registran por separado, sin sustituir el importe original.

### Corregir una aportación

Implementación local del **31-12-2026**, por aprobación del usuario. Mantiene ADMIN/PARTNER y aliases; no amplía permisos por nombre ni consulta/configura la cuenta indicada. Un empleado/Obrador no obtiene acceso a Fondo por esta función.

1. Abrir **Fondo → Historial de Depósitos → Corregir aportación**.
2. Introducir el importe real positivo (hasta 99.999.999,99 €, máximo dos decimales) y motivo de 3–500 caracteres.
3. **Revisar corrección** consulta el estado actual en servidor sin escribir. Muestra anterior → nuevo, diferencia, fondo actual/resultante y dónde se aplicará. Cambiar importe o motivo invalida la revisión.
4. **Confirmar corrección** registra una nueva rectificación y auditoría con actor de sesión. El depósito original conserva importe, autor, fecha y descripción. El historial muestra importe efectivo y permite desplegar original y todas las rectificaciones.

Ejemplo: original **280 €**, importe real **180 €** → rectificación **−100 €**. No representa una retirada física ni un gasto. Corregir después 180 → 190 añade +10, no vuelve a restar 100.

**Decisión de conservación de cierres:** la rectificación actúa sobre el saldo disponible actual, **no recalcula retroactivamente los cierres anteriores**. Con turno abierto incrementa apertura/final por la diferencia, sin tocar ventas, gastos, ticket o estado. Sin turno abierto ya cuenta en GET del fondo y queda pendiente para la siguiente apertura o reapertura autorizada del último turno. No permite reabrir históricos ni cambia permisos de reapertura. Un saldo negativo se muestra y advierte, sin ocultarlo.

`FundAdditionCorrection` registra original, revisión por depósito, anterior/nuevo/diferencia Decimal, motivo, actor/fecha y `appliedShiftId` opcional. Se suman solo diferencias pendientes (`appliedShiftId=null`); al abrir/reabrir se incorporan y vinculan al turno **en la misma transacción**. Después se heredan con el fondo normal y no se suman otra vez. El cálculo sigue usando aportaciones originales, no el importe efectivo de la lista, para no descontar dos veces.

GET de revisión usa `RepeatableRead`. PATCH toma el lock de fondo `(6432101)` compartido con aportaciones, apertura/cierre/reapertura y gastos, en `ReadCommitted`, y vuelve a comprobar revisión, importe anterior, turno abierto y fondo revisado. Cambio concurrente da 409 sin rectificación; hay que revisar de nuevo. Doble envío no duplica el ajuste. Rectificación/saldo/auditoría son una transacción; fallo de auditoría impide éxito. Son controles del circuito servidor, no garantías frente a escrituras SQL externas.

La UI conserva importe/motivo si falla. Ante conflicto o respuesta incierta exige nueva revisión; nunca reintenta PATCH automáticamente. Si guardar tuvo éxito pero recargar falla, informa que ya se guardó y oculta acciones del historial hasta actualizar.

### Activación de rectificaciones

Nueva [`20261231030000_add_fund_addition_corrections`](../../prisma/migrations/20261231030000_add_fund_addition_corrections/migration.sql), **aplicada y verificada con autorización posterior el 31-12-2026 en la base configurada**. Generada por diff de datamodels sin conexión y ajustada con transacción/timeouts, checks monetarios/revisión/motivo, FKs restrictivas, unicidad depósito/revisión e índices de pendientes/actor. Tabla con RLS y sin grants PUBLIC/anon/authenticated ni políticas cliente; usa Auth.js/Prisma existente, no Supabase Auth ni proveedores nuevos. No modifica filas de depósitos/cuentas/turnos ni SQL de las 46 migraciones aplicadas anteriormente.

La aplicación autorizada se limitó a esta migración: preflight en conexiones runtime/CLI con TLS verificado confirmó mismo proyecto/base que Storage, 46 migraciones correctas y única pendiente la de rectificaciones. `pnpm exec prisma migrate deploy` 7.10.0 la aplicó sin editar SQL. Postflight independiente en ambas conexiones: **47 completas, 0 pendientes/fallidas, checksums correctos**, diez columnas, tres checks y tres FKs restrictivas validados, cuatro índices válidos/listos y unicidad depósito/revisión. RLS sin políticas/permisos cliente/públicos y permisos servidor correctos; SELECT `LIMIT 0`, sin filas financieras. Catálogo anterior de FundAddition/Shift/ShiftClose/AuditEvent/User/CurrentExpense conservado, incluidos columnas/constraints/índices/acceso. Informes privados `fund-correction-migration-{preflight,postflight}.json` y log CLI en temporal OpenCode.

Código todavía local, sin commit/push/despliegue en esta operación; aplicar esquema no publica la pantalla ni corrige depósitos. Otros destinos requieren su propia migración. Despliegue coordinado de GET fondo, apertura/reapertura y correcciones. **No registrar rectificaciones con servidores antiguos:** desconocen el ledger pendiente y podrían omitirlo al abrir/reabrir. Una vez existan rectificaciones, no revertir al código antiguo ni borrar ajustes para revertir. Tabla ausente devuelve 503 privado en las rutas que la necesitan, no un fallback que ignore dinero. No hay nuevas variables ni operaciones automáticas sobre aportaciones reales. La suite y el contrato estático no equivalen a concurrencia SQL o navegador; la verificación remota posterior sí acredita aplicación/permisos, no operativa real. SQL aplicado queda inmutable. [Evidencia y límites](../testing.md#rectificaciones-de-aportaciones-al-fondo).

## Efectivo

`/socio/efectivo` → destino por turno → PATCH cash-tracking G, upsert CashTracking. No crea aporte, movimiento de FundsAccount ni depósito bancario. Historial de turnos es lectura con filtros locales; dashboard suma datos declarados.

[API](../api/shifts.md) · [Reglas](../business-rules.md).
