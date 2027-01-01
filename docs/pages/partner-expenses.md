# `/socio/gastos` — gastos corrientes

Fuente: [`socio/gastos/page.tsx`](../../src/app/(dashboard)/socio/gastos/page.tsx). Cliente; sesión, [AppHeader](../components/app-header.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Entrada **Gestión → Gastos corrientes** para socio. Reutiliza el panel retirado de Facturas: gastos de turno y gastos extra, búsqueda/mes/paginación, alta extra, edición y anulación según estado y permisos.

La sesión habilita el panel para ADMIN/PARTNER; el servidor sigue comprobando funciones y restricciones en las mismas APIs. Cargar una pantalla no concede derechos nuevos.

Los gastos registrados representan **salidas ya pagadas**, sin autorización previa ni segunda ejecución en Pagos. `/socio/pagos` redirige aquí y el menú Pagos desaparece. Se conserva REGISTERED y la visualización histórica, sin convertir estados a PAID, crear pagos/ledger ficticios, cambiar permisos ni duplicar el efecto en el fondo. POST pagos retirado y documentos pagables vacíos; estas pantallas siguen usando las APIs compartidas de gastos. [Activación previa del enum](../flows/payments.md#activación-del-estado-registrado). [Facturas](partner-invoices.md) conserva su circuito.

Loading de sesión propio; resto de estados/cancelaciones/mensajes en el componente. [Flujo](../flows/payments.md).
