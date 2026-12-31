# `/admin/pagos`

Fuente: [`admin/pagos/page.tsx`](../../src/app/(dashboard)/admin/pagos/page.tsx). Cliente sin estado propio, [AppHeader](../components/app-header.md) + [PaymentsPanel](../components/payments-panel.md).

Selección de entidad, gastos y registro de pago son internos al panel. Sin autorización/rechazo de gastos: los registrados con acreedor y saldo son pagables directamente. **Sin registro de pagos de facturas**, también bloqueado en API; historial conservado. APIs conservan EXECUTE y controles de importes/cuentas/periodos; anticipos mantienen autorización y segregación, no basta ser visitante de `/admin`. No hay aquí pantalla de configuración de cuentas, reglas, arqueos, conciliación o cierre aunque exista API.

[Pagos](../flows/payments.md) · [API](../api/payments.md).
