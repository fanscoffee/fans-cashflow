# `/socio/fondo`

Fuente: [`socio/fondo/page.tsx`](../../src/app/(dashboard)/socio/fondo/page.tsx). Cliente; sesión y cabecera. Carga lista completa de aportaciones y GET fund (`cache:"no-store"`).

Estado: aportaciones/fondo/loading, mensajes, fechas desde/hasta, texto y página; filtros locales y revelado acumulativo en bloques de 10. Solo ADMIN/PARTNER: otros roles no consultan directorio ni ofrecen acciones. Carga inicial con AbortController, errores explícitos y actualización conjunta; una carga fallida no se presenta como historial vacío.

| Acción | Efecto |
|---|---|
| Aportar importe y descripción | RHF/Zod: mínimo 0.01; POST fund-additions; éxito resetea y recarga ambas consultas |
| Filtrar fechas/texto | Memoria local; reinicia paginación, no escribe |
| Limpiar filtros | Resetea fechas/texto y bloque visible |
| Cargar más | Aumenta bloque acumulado de 10, sin nueva petición |
| Corregir aportación | [FundCorrectionPanel](../components/fund-correction-panel.md): importe real/motivo, revisión del impacto y confirmación; conserva original/historial y actualiza saldo/lista |
| Ver correcciones | Despliega anterior/nuevo/diferencia, motivo, actor/fecha y estado de incorporación; no permite borrar ajustes |

No hay edición destructiva ni borrado: `amount` de lista es efectivo y `originalAmount` conserva el depósito inicial. Una corrección crea registro separado, con actualización del abierto o pendiente para siguiente apertura; no reescribe cierres anteriores ni genera gasto/retirada. No hay excepción por nombre. Si guardar tuvo éxito pero recargar falla, indica que no se repita y exige actualizar antes de mostrar otras acciones. Nueva tabla **aplicada/verificada con autorización**, código aún local sin desplegar. [Flujo y activación](../flows/shifts-fund.md#corregir-una-aportación).
