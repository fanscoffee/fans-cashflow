# `/admin/gastos` — gastos corrientes

Fuente: [`admin/gastos/page.tsx`](../../src/app/(dashboard)/admin/gastos/page.tsx). Cliente; sesión, [AppHeader](../components/app-header.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Entrada **Gestión → Gastos corrientes** para administrador. Espera la sesión y habilita el seguimiento a ADMIN/PARTNER, igual que antes en Facturas. El proxy mantiene sus controles por prefijo y las APIs de gastos conservan funciones, permisos y reglas actuales.

Controles del panel: buscar, filtrar por mes, paginar, registrar gasto extra, editar gastos permitidos y anular con confirmación. Incluye tanto gastos de turno como extra sin turno. Los formularios y peticiones son los existentes; no hay traslado de datos ni endpoints nuevos.

La página aclara que autorización/rechazo y registro de pagos siguen en **Pagos**. Registrar gastos desde `/empleado` no cambia. Facturas operativas se gestionan por separado en [Facturas](admin-invoices.md).

Estados: loading de sesión en página; carga, vacío, errores y formularios pertenecen al panel. [Flujo de gastos y pagos](../flows/payments.md).
