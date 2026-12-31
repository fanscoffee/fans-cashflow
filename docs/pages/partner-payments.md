# `/socio/pagos`

Fuente: [`socio/pagos/page.tsx`](../../src/app/(dashboard)/socio/pagos/page.tsx). Cliente; cabecera + [PaymentsPanel](../components/payments-panel.md); sin estado propio.

Controles: entidad, selección de gasto/importe/medio/cuenta/fecha y registrar pago. Sin autorizar/rechazar gastos corrientes; se ofrecen los registrados con acreedor y saldo pendiente. **Sin registro de pagos de facturas**, bloqueado también en API y sin borrar historial; anticipos conservan sus reglas. Carga y mensajes son del panel. Fallback PARTNER depende de asignaciones activas globales por función; no prometer ejecución universal.

No integra banco ni ofrece toda la administración/conciliación de API. [Flujo](../flows/payments.md).
