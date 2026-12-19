# `/socio/efectivo`

Fuente: [`socio/efectivo/page.tsx`](../../src/app/(dashboard)/socio/efectivo/page.tsx). Cliente; sesión/cabecera, mes/año inicializados y carga GET cash-tracking.

Estado: turnos/loading, ID guardando y periodo. Muestra efectivo y clasificación de destino.

| Acción | Handler → resultado |
|---|---|
| Cambiar periodo | `load` consulta mes/año |
| Seleccionar destino por turno | `handleDestinationChange` → PATCH `{shiftId,destination}`; actualiza/recarga clasificación |
| Exportar | `downloadCSV` local de filas actuales |

Destinos: depósito, ingreso en fondo, guardado y FANS; son etiquetas `CashTracking`. **No crean aportación, asiento de FundsAccount ni depósito bancario.** Sin importe transferido externo. Ver manejo de errores de fuente: no hay estado de error general dedicado. ADMIN/PARTNER en servidor. [Fondo](../flows/shifts-fund.md) · [exports](../flows/exports.md).
