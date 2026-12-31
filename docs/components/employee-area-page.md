# EmployeeAreaPage

Fuente: [`employees/employee-area-page.tsx`](../../src/components/employees/employee-area-page.tsx). Cliente; prop `manage=false`.

Compone AppHeader, control de sesión/roles, EmployeeProfilePanel y, para gestión, EmployeeWeeklySchedule. En modo personal permite EMPLOYEE/BAKERY y aliases, fija ID de sesión y no consulta directorio. En gestión exige ADMIN/PARTNER; abre Cafetería → Calendario semanal y ofrece selector Cafetería/Obrador y Perfiles y nóminas. `ManagedTeam` carga GET `/api/empleados` para Cafetería o `?team=BAKERY` para Obrador; cada equipo conserva su selección y estado. El selector cambia el panel con key por usuario, sin conservar datos del empleado anterior. Los calendarios se montan al visitar cada equipo; alternar equipos/vistas los oculta pero no desmonta, conservando borradores locales sin publicar. Solo se monta el perfil del equipo/vista activos.

El directorio devuelve solo cuentas laborales EMPLOYEE/BAKERY con pertenencia efectiva al equipo y acceso activo (`authVersion >= 0`), igual que el cuadrante conjunto. Si no hay pertenencias explícitas, conserva el equipo por rol. Las personas compartidas pueden aparecer en ambos directorios con el mismo ID/perfil. **Actualizar lista de empleados** recarga la plantilla tras guardar equipos; los calendarios se recargan explícitamente sin perder borradores de forma automática. Las cuentas revocadas no aparecen en el desplegable, sin borrar perfiles/nóminas/histórico. Si no quedan cuentas seleccionables, muestra «No hay empleados activos.» y no monta un perfil.

Estados: sesión/carga del directorio/error/reintento/lista vacía. Cancelación con AbortController; el panel se encarga de su carga por año. Un rol sin permiso no provoca consultas laborales.

Activa `useAutoLogout` para EMPLOYEE/BAKERY en modo personal; no altera el cierre de sesión de los gestores. Obrador accede desde `/obrador/perfil`, sin acceso a turno/caja ni a gestión de Equipo.

[Páginas](../pages/README.md) · [Panel](employee-profile-panel.md) · [Flujo](../flows/employee-profile.md).
