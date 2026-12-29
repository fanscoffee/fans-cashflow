# `/admin/equipo` — Equipo

Fuente: [`admin/equipo/page.tsx`](../../src/app/(dashboard)/admin/equipo/page.tsx). Composición de [EmployeeAreaPage](../components/employee-area-page.md) con `manage`.

Entrada Gestión → Equipo. ADMIN y PARTNER pueden seleccionar empleado y año, registrar fecha de entrada, publicar/retirar nóminas PDF privadas, registrar/corregir horarios y trabajo/festivos, registrar/anular vacaciones. El socio utiliza normalmente [su ruta equivalente](partner-team.md); los endpoints mantienen el mismo permiso.

Abre **Calendario semanal**: equipo completo, días/horas, arrastrar/editar bloques y publicar semana. **Perfiles y nóminas** conserva la gestión individual. Los empleados solo ven sus propios horarios tras publicar. [Calendario y estados](../components/employee-weekly-schedule.md).

Las modificaciones se auditan. Fechas/jornadas existentes incluyen versión; fallo no descarta formulario. No se altera caja, fondo, facturas o pagos.

Marcar y guardar «Día festivo» junto con «Día realmente trabajado» genera 1 día libre extra en el saldo del año; solo festivo no suma. Editar las marcas recalcula el descanso sin duplicarlo. El panel desglosa vacaciones ordinarias y compensación.

Requiere migración y bucket privado; no genera información laboral automáticamente. [Panel](../components/employee-profile-panel.md) · [Flujo](../flows/employee-profile.md).
