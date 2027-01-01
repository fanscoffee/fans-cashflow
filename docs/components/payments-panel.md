# PaymentsPanel

**Componente retirado del código el 01-01-2027.** Ficha conservada como referencia histórica; el fichero `src/components/payments/payments-panel.tsx` y sus pruebas de ejecución ya no existen.

El panel convertía gastos registrados en «pendientes de pago» y ofrecía otro registro de salida, redundante con la operativa confirmada: los gastos ya se han pagado al anotarlos. Ya no hay panel, formulario ni efecto que consulte dashboard/configuración desde estas páginas.

Las rutas [admin](../pages/admin-payments.md)/[socio](../pages/partner-payments.md) redirigen a Gastos corrientes; menú/capability payments retirados. POST pagos y el servicio rechazan altas con 410, incluidos clientes antiguos y peticiones mixtas; dashboard/documentos devuelven gastos vacíos sin derivar deuda.

No se eliminan históricos ni se cambian estados/importes reales. No se crean Payment, aplicaciones, movimientos o auditorías de pago para «marcar pagados» los gastos. Gastos corrientes mantiene su formulario/API y el cálculo de fondo existente.

Regresiones actuales: [páginas/redirecciones](../../src/app/(dashboard)/__tests__/module-pages.test.tsx), [navegación](../../src/components/__tests__/app-header.test.tsx), [rechazo del servicio sin DB](../../src/lib/__tests__/payments-module-retirement.test.ts), [API](../../src/app/api/pagos/__tests__/workflow-routes.test.ts) y [histórico/reversión](../../src/app/api/pagos/[id]/__tests__/route.test.ts).

Las APIs compartidas, de mantenimiento histórico y de anticipos conservan sus controles; no se hace una retirada comercial configurable ni se borran tablas. [Alcance](../flows/payments.md#retirada-del-módulo-operativo-de-pagos).
