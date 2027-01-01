# `/admin/gastos` — gastos corrientes

Fuente: [`admin/gastos/page.tsx`](../../src/app/(dashboard)/admin/gastos/page.tsx). Cliente; sesión, [AppHeader](../components/app-header.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Entrada **Gestión → Gastos corrientes** para administrador. Espera la sesión y habilita el seguimiento a ADMIN/PARTNER, igual que antes en Facturas. El proxy mantiene sus controles por prefijo y las APIs de gastos conservan funciones, permisos y reglas actuales.

Controles del panel: buscar, filtrar por mes, paginar, registrar gasto extra, editar gastos permitidos y anular con confirmación. Incluye tanto gastos de turno como extra sin turno. Los formularios y peticiones son los existentes; no hay traslado de datos ni endpoints nuevos.

La página aclara que registra **gastos ya pagados**, sin autorización previa ni segundo registro de pago. Pagos se retira de la navegación y `/admin/pagos` redirige aquí. Turno y extra mantienen REGISTERED y la compatibilidad de estados históricos, sin reescribirlos a PAID ni crear Payment/ledger automáticos. Gastos conserva formulario, edición/anulación, permisos y cálculo del fondo; los listados de Pagos ya no los ofrecen como deuda. [Facturas](admin-invoices.md) conserva su circuito separado. [Activación previa del enum](../flows/payments.md#activación-del-estado-registrado).

Estados: loading de sesión en página; carga, vacío, errores y formularios pertenecen al panel. [Flujo de gastos y pagos](../flows/payments.md).
