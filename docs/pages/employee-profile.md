# `/empleado/perfil` — Perfil

Fuente: [`empleado/perfil/page.tsx`](../../src/app/(dashboard)/empleado/perfil/page.tsx). Página servidor que compone [EmployeeAreaPage](../components/employee-area-page.md), cliente; cabecera con entrada Perfil tanto móvil como escritorio.

Sesión EMPLOYEE requerida en UI; la API vuelve a comprobar propiedad y rol. Consulta datos del ID autenticado, no carga el directorio. El empleado únicamente consulta nóminas, horarios, días trabajados/festivos y vacaciones por año, y descarga sus PDFs.

Sin fecha de alta muestra configuración pendiente; error/carga/reintento explícitos. No muestra formularios de gestión ni solicitudes de vacaciones. Aplica cierre por inactividad de dos minutos como la pantalla principal del empleado.

El saldo muestra vacaciones ordinarias y descanso por festivos trabajados por separado; el total generado/disponible suma ambos. Cada festivo realmente trabajado aporta un día adicional sin consumir el máximo ordinario de 30.

**Mi horario** muestra únicamente el calendario semanal publicado por los responsables, filtrado exclusivamente al empleado de la sesión. No ve borradores ni horarios de compañeros, ni puede mover bloques o confirmar asistencia. Los registros históricos y cómputos de asistencia se consultan en **Días trabajados y festivos**, no debajo del calendario.

[Panel](../components/employee-profile-panel.md) · [Flujo y activación](../flows/employee-profile.md) · [API](../api/employee-profile.md).
