# `/admin/pagos`

Fuente: [`admin/pagos/page.tsx`](../../src/app/(dashboard)/admin/pagos/page.tsx). Cliente sin estado propio, [AppHeader](../components/app-header.md) + [PaymentsPanel](../components/payments-panel.md).

Selección de entidad, documentos, autorización/rechazo de gasto y registro de pago son internos al panel. APIs aplican funciones y segregación, no basta ser visitante de `/admin`. No hay aquí pantalla de configuración de cuentas, reglas, arqueos, conciliación o cierre aunque exista API.

[Pagos](../flows/payments.md) · [API](../api/payments.md).
