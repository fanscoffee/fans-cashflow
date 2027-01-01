# `/admin/pagos`

Fuente: [`admin/pagos/page.tsx`](../../src/app/(dashboard)/admin/pagos/page.tsx). **Entrada retirada**: componente servidor que redirige con `redirect("/admin/gastos")`, sin panel, peticiones ni formulario de pagos.

Decisión del 01-01-2027: los gastos registrados son salidas ya pagadas, no documentos que deban «pagarse» otra vez. Se elimina Pagos de navegación móvil/escritorio y del catálogo de módulos; los enlaces antiguos llegan a Gastos corrientes. El proxy conserva sesión/roles.

POST pagos y su servicio devuelven 410 `PAYMENTS_MODULE_REMOVED`; dashboard/documentos ya no derivan gastos pendientes. No se borran históricos ni se generan pagos/ledger ficticios. El cambio no consulta/modifica Supabase ni necesita migración. Consultas y mantenimiento histórico autorizado se conservan; no se elimina `/api/pagos/**` porque incluye gastos, permisos y adjuntos de facturas.

[Pagos](../flows/payments.md) · [API](../api/payments.md).
