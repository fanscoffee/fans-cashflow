# `/socio/fondo`

Fuente: [`socio/fondo/page.tsx`](../../src/app/(dashboard)/socio/fondo/page.tsx). Cliente; sesión y cabecera. Carga lista completa de aportaciones y GET fund (`cache:"no-store"`).

Estado: aportaciones/fondo/loading, mensajes, fechas desde/hasta, texto y página; filtros locales y revelado acumulativo en bloques de 10.

| Acción | Efecto |
|---|---|
| Aportar importe y descripción | RHF/Zod: mínimo 0.01; POST fund-additions; éxito resetea y recarga ambas consultas |
| Filtrar fechas/texto | Memoria local; reinicia paginación, no escribe |
| Limpiar filtros | Resetea fechas/texto y bloque visible |
| Cargar más | Aumenta bloque acumulado de 10, sin nueva petición |

No hay editar/borrar aportación. Fallos POST visibles; no asumir que lista vacía demuestra ausencia de datos si la carga falla. API exige gestor para aportaciones. Nueva aportación con turno abierto modifica sus fondos en transacción. [Flujo](../flows/shifts-fund.md).
