# `/socio/gastos` — gastos corrientes

Fuente: [`socio/gastos/page.tsx`](../../src/app/(dashboard)/socio/gastos/page.tsx). Cliente; sesión, [AppHeader](../components/app-header.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Entrada **Gestión → Gastos corrientes** para socio. Reutiliza el panel retirado de Facturas: gastos de turno y gastos extra, búsqueda/mes/paginación, alta extra, edición y anulación según estado y permisos.

La sesión habilita el panel para ADMIN/PARTNER; el servidor sigue comprobando funciones y restricciones en las mismas APIs. Cargar una pantalla no concede derechos nuevos.

Autorización/rechazo y ejecución permanecen en **Pagos**; el registro de gasto desde turno no cambia. Sin migración de datos ni cambio de importes o estados. [Facturas](partner-invoices.md) queda dedicada a documentos operativos.

Loading de sesión propio; resto de estados/cancelaciones/mensajes en el componente. [Flujo](../flows/payments.md).
