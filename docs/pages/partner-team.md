# `/socio/equipo` — Equipo

Fuente: [`socio/equipo/page.tsx`](../../src/app/(dashboard)/socio/equipo/page.tsx). Misma composición `EmployeeAreaPage manage` que [administrador](admin-team.md).

Entrada Gestión → Equipo para PARTNER/SOCIO. Mismas funciones y acceso a nóminas que ADMIN por decisión expresa del producto. Empleados no pueden acceder a la gestión ni escribir mediante API.

Ofrece **Cafetería / Obrador**: directorio y calendario por pertenencia de planificación, independiente del rol EMPLOYEE/BAKERY. **Perfiles y nóminas → Equipos donde puede trabajar** permite ambos con un solo perfil, alta, nóminas y vacaciones, sin ampliar permisos. La paleta identifica compartidas y muestra turnos ajenos como referencia no editable, sin cobertura propia; Mi horario reúne los dos equipos de la persona. Cada equipo publica su propia semana/revisión/festivos; alternar conserva borradores. Obrador mantiene su consulta en `/obrador/perfil`, sin gestión/caja. Política RRHH intacta. [Pertenencia múltiple local y migración aplicada/verificada](../flows/employee-profile.md#pertenencia-múltiple-31-12-2026-aplicada).

Selecciona trabajador/año y delega edición/publicación/anulación al [panel](../components/employee-profile-panel.md). No es un sistema de solicitudes, cálculo salarial o fichaje.

La vista inicial es **Calendario semanal**, con personas de acceso activo y bloques movibles por día/hora, franja **06:30–21:30** y tiradores para cambiar entrada/salida directamente sin formulario; guardar publica la semana. Cuentas revocadas excluidas del calendario y del selector individual de **Perfiles y nóminas**, sin borrar historial. Los empleados consultan solo sus bloques publicados. [Interacción y límites](../components/employee-weekly-schedule.md).

Dentro del perfil seleccionado, **Mi horario** es consulta exclusiva del calendario publicado de esa persona, no del socio ni de todo el equipo. La tabla/formulario de jornadas queda únicamente en **Días trabajados y festivos**.

Los festivos realmente trabajados generan un día libre adicional por fecha, visible en el desglose y sumado al total; se guardan ambas marcas de la jornada. Corregirlas recalcula el saldo, sin añadir días por marcar únicamente festivo.

[Flujo, privacidad y activación](../flows/employee-profile.md) · [API](../api/employee-profile.md).
