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

`/socio/fondo` → importe >0/descripción → POST fund-additions G. Crea FundAddition; si turno abierto incrementa apertura/final bajo mismo lock. Éxito recarga ambas consultas; no hay editar/borrar en UI. Filtros y paginación son locales.

## Efectivo

`/socio/efectivo` → destino por turno → PATCH cash-tracking G, upsert CashTracking. No crea aporte, movimiento de FundsAccount ni depósito bancario. Historial de turnos es lectura con filtros locales; dashboard suma datos declarados.

[API](../api/shifts.md) · [Reglas](../business-rules.md).
