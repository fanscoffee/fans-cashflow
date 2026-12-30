# `/socio/gastos` — gastos corrientes

Fuente: [`socio/gastos/page.tsx`](../../src/app/(dashboard)/socio/gastos/page.tsx). Cliente; sesión, [AppHeader](../components/app-header.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Entrada **Gestión → Gastos corrientes** para socio. Reutiliza el panel retirado de Facturas: gastos de turno y gastos extra, búsqueda/mes/paginación, alta extra, edición y anulación según estado y permisos.

La sesión habilita el panel para ADMIN/PARTNER; el servidor sigue comprobando funciones y restricciones en las mismas APIs. Cargar una pantalla no concede derechos nuevos.

Los gastos se registran **sin autorización previa**, también desde turno; **Pagos** mantiene la ejecución separada. Estado REGISTERED nuevo y pendientes/autorizados históricos mostrados como registrados, sin convertir rechazos ni crear pagos automáticamente. Requiere [migración aditiva del enum](../flows/payments.md#activación-del-estado-registrado), sin reescritura masiva de datos. [Facturas](partner-invoices.md) conserva su propio circuito.

Loading de sesión propio; resto de estados/cancelaciones/mensajes en el componente. [Flujo](../flows/payments.md).
