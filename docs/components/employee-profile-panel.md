# EmployeeProfilePanel

Fuente: [`employees/employee-profile-panel.tsx`](../../src/components/employees/employee-profile-panel.tsx). Cliente; `userId:string`, `manage=false`. El flag UI no es autoridad: APIs validan siempre.

Se reutiliza completo para Cafetería (EMPLOYEE) y Obrador (BAKERY), sin duplicar formularios ni reglas de devengo/asistencia/documentos. Consulta propia desde sus rutas Perfil y gestión ADMIN/PARTNER desde el equipo seleccionado. El calendario individual reúne ambos equipos de esa persona en servidor; la política RRHH sigue separada y no se activa modo restringido por esta ampliación.

Tras configurar la fecha real de entrada, el gestor dispone de **Equipos donde puede trabajar**, checkboxes Cafetería/Obrador y **Guardar equipos**. Permite ambos, sin duplicar perfil ni cambiar rol/permisos. Envía PATCH `TEAMS` con versión del perfil; selección vacía deshabilita guardar. Error conserva selección; éxito recarga el perfil y explica que hay que actualizar directorios/calendarios explícitamente, sin publicar ni descartar borradores automáticamente. El trabajador ve sus equipos efectivos pero nunca el formulario. Retirar un equipo con turnos publicados desde hoy se rechaza en servidor. [Migración aplicada y coordinación de despliegue](../flows/employee-profile.md#pertenencia-múltiple-31-12-2026-aplicada).

GET perfil/año con `no-store` y AbortController. Estados: payload, año, apartado, carga, guardado, error/éxito, revisión de recarga y formulario de jornada. Respuestas abortadas no sustituyen otro empleado/año. Error inicial oculta datos anteriores y permite reintentar.

Muestra identidad, fecha de entrada y resumen de vacaciones; si falta alta no inventa saldo. Cuatro botones de apartado con `aria-pressed`:

El resumen desglosa «Acumuladas de años anteriores» (`carryover`), vacaciones ordinarias (`vacationEarned`) y descanso por festivos trabajados (`holidayEarned`); «Generadas hasta hoy» y disponibles incluyen los tres. Desde 2026, pendientes y déficits pasan al año siguiente, sin caducidad automática; el límite de 30 afecta solo al nuevo devengo ordinario anual. Para años futuros se informa del arrastre previsto (`carryoverAnnual`) separado del devengado hasta hoy. No se anticipan festivos futuros; el saldo depende del histórico registrado. Tras corregir jornadas o anular vacaciones, el GET recalcula sin duplicar aportaciones ni crear créditos persistidos.

- Nóminas: enlaces a descarga autenticada, vacío; gestión multipart PDF/mes y retirada confirmada. GET devuelve `payrollAccess`; sin permiso de lectura oculta archivos y muestra aviso RRHH, sin permiso de gestión no ofrece publicar/retirar. Calendario/jornadas permanecen separados.
- Mi horario: únicamente [calendario semanal publicado](employee-weekly-schedule.md) de `userId`, en modo consulta **también al abrirlo desde Equipo como gestor**. Sin formulario de jornada ni tabla/cómputo de asistencia. La consulta se filtra en servidor a la persona seleccionada; el empleado no puede elegir otra. La planificación/edición conjunta vive en Calendario de Equipo.
- Días trabajados y festivos: conserva las jornadas históricas, su tabla, resumen de días/festivos realmente marcados y formularios autorizados del gestor. No deduce presencia del horario o de caja.
- Vacaciones: lista de periodos; gestor registra o anula con confirmación. Sin solicitudes de empleado.

Cambio de fecha en formulario recupera los valores/versiones de la jornada ya cargada; las recargas tras guardar actualizan versión. POST/PATCH/DELETE conservan valores ante fallo y recargan tras éxito. Fecha de entrada y jornadas existentes reenvían `expectedUpdatedAt`.

Festivo sin trabajo confirmado muestra aviso de que no genera descanso. En jornadas pasadas existe un botón «Confirmar festivo trabajado (+1 día libre)» con confirmación; conserva horario, notas, nombre y versión de la jornada al hacer PATCH. No modifica las demás fechas.

Las notas son visibles al empleado, no un archivo confidencial adicional del gestor. No hay exportación, fichaje, nómina calculada, adjuntos públicos ni mutaciones del empleado.

[Contrato y reglas](../flows/employee-profile.md) · [API](../api/employee-profile.md).
