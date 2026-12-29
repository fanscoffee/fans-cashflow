# EmployeeAreaPage

Fuente: [`employees/employee-area-page.tsx`](../../src/components/employees/employee-area-page.tsx). Cliente; prop `manage=false`.

Compone AppHeader, control de sesión/roles y EmployeeProfilePanel. En modo personal fija ID de sesión y no consulta directorio. En gestión exige ADMIN/PARTNER y carga GET `/api/empleados`; selector cambia el panel con key por usuario, sin conservar datos del empleado anterior.

Estados: sesión/carga del directorio/error/reintento/lista vacía. Cancelación con AbortController; el panel se encarga de su carga por año. Un rol sin permiso no provoca consultas laborales.

Activa `useAutoLogout` únicamente para EMPLOYEE en modo personal; no altera el cierre de sesión de los gestores.

[Páginas](../pages/README.md) · [Panel](employee-profile-panel.md) · [Flujo](../flows/employee-profile.md).
