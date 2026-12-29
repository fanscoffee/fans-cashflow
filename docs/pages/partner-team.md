# `/socio/equipo` — Equipo

Fuente: [`socio/equipo/page.tsx`](../../src/app/(dashboard)/socio/equipo/page.tsx). Misma composición `EmployeeAreaPage manage` que [administrador](admin-team.md).

Entrada Gestión → Equipo para PARTNER/SOCIO. Mismas funciones y acceso a nóminas que ADMIN por decisión expresa del producto. Empleados no pueden acceder a la gestión ni escribir mediante API.

Selecciona trabajador/año y delega edición/publicación/anulación al [panel](../components/employee-profile-panel.md). No es un sistema de solicitudes, cálculo salarial o fichaje.

La vista inicial es **Calendario semanal**, con todas las personas y bloques movibles por día/hora; guardar publica la semana. La pestaña **Perfiles y nóminas** mantiene selector individual. Los empleados consultan solo sus bloques publicados. [Interacción y límites](../components/employee-weekly-schedule.md).

Los festivos realmente trabajados generan un día libre adicional por fecha, visible en el desglose y sumado al total; se guardan ambas marcas de la jornada. Corregirlas recalcula el saldo, sin añadir días por marcar únicamente festivo.

[Flujo, privacidad y activación](../flows/employee-profile.md) · [API](../api/employee-profile.md).
