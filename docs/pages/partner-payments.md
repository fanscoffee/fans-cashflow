# `/socio/pagos`

Fuente: [`socio/pagos/page.tsx`](../../src/app/(dashboard)/socio/pagos/page.tsx). Cliente; cabecera + [PaymentsPanel](../components/payments-panel.md); sin estado propio.

Controles: entidad, selección de documento/importe/medio/cuenta/fecha, registrar pago y autorizar/rechazar gastos. Carga y mensajes son del panel. Fallback PARTNER depende de asignaciones activas globales por función; no prometer autorización universal.

No integra banco ni ofrece toda la administración/conciliación de API. [Flujo](../flows/payments.md).
