# `/admin/equipo` — Equipo

Fuente: [`admin/equipo/page.tsx`](../../src/app/(dashboard)/admin/equipo/page.tsx). Composición de [EmployeeAreaPage](../components/employee-area-page.md) con `manage`.

Entrada Gestión → Equipo. ADMIN y PARTNER pueden seleccionar empleado y año, registrar fecha de entrada, publicar/retirar nóminas PDF privadas, registrar/corregir horarios y trabajo/festivos, registrar/anular vacaciones. El socio utiliza normalmente [su ruta equivalente](partner-team.md); los endpoints mantienen el mismo permiso.

Selector **Cafetería / Obrador**: plantilla por pertenencias de planificación; sin configurar conserva el equipo por rol EMPLOYEE/BAKERY. En **Perfiles y nóminas → Equipos donde puede trabajar**, el gestor puede marcar ambos sin cambiar rol, alta ni duplicar datos laborales. Cada calendario tiene sus propios festivos, revisión y publicación: publicar uno no sustituye el otro. Personas compartidas identificadas y turnos del otro equipo solo de referencia, sin cobertura propia. Mi horario combina los dos equipos de la persona. Se conservan borradores al alternar y franja 06:30–21:30. Nóminas mantienen política RRHH. [Pertenencia múltiple local, migración aplicada/verificada](../flows/employee-profile.md#pertenencia-múltiple-31-12-2026-aplicada).

Abre **Calendario semanal**: equipo de acceso activo en franja **06:30–21:30**, mover bloques y estirar sus bordes para cambiar duración sin formulario; publicar semana aplica los cambios a empleados. Las cuentas revocadas quedan fuera del cuadrante y del selector de **Perfiles y nóminas**, conservando historial sin borrarlo. Los empleados solo ven sus propios horarios tras publicar. [Calendario y estados](../components/employee-weekly-schedule.md).

En un perfil, **Mi horario** muestra solo el calendario publicado de la persona seleccionada, en consulta; no muestra el formulario antiguo ni horarios del socio/compañeros. Registrar asistencia y festivos se mantiene en **Días trabajados y festivos**.

Las modificaciones se auditan. Fechas/jornadas existentes incluyen versión; fallo no descarta formulario. No se altera caja, fondo, facturas o pagos.

Marcar y guardar «Día festivo» junto con «Día realmente trabajado» genera 1 día libre extra en el saldo del año; solo festivo no suma. Editar las marcas recalcula el descanso sin duplicarlo. El panel desglosa vacaciones ordinarias y compensación.

Requiere migración y bucket privado; no genera información laboral automáticamente. [Panel](../components/employee-profile-panel.md) · [Flujo](../flows/employee-profile.md).
