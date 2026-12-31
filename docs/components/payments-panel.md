# PaymentsPanel

Fuente: [`payments/payments-panel.tsx`](../../src/components/payments/payments-panel.tsx). Cliente sin props en pagos admin/socio; sesión/roles/enums.

Estado entidad, configuración/dashboard, documento seleccionado, loading/saving/mensajes y formulario fecha/medio/cuenta/importe. Efecto carga en paralelo GET configuración + dashboard por entidad.

| Control | Acción / condición |
|---|---|
| Entidad | Recarga cuentas/documentos; **no limpia necesariamente selección/medio anteriores** |
| Seleccionar documento | Prepara pendiente; solo una aplicación en este formulario |
| Registrar pago | POST pagos con entidad/fecha/medio/cuenta/acreedor y una aplicación; éxito limpia/recarga |
| Valores de pago | Importe numérico, cuenta/medio requeridos, pendiente mostrado; servidor valida con Decimal |

No hay cola ni botones de autorización/rechazo de gastos. Los documentos pagables incluyen gastos REGISTERED y PENDING_AUTHORIZATION/AUTHORIZED históricos, con acreedor y saldo pendiente; etiqueta «Gastos pendientes de pago», no autorizados. No reactiva DRAFT/REJECTED/VOID/CLOSED ni paga automáticamente. `pendingExpenses` de clientes antiguos no genera controles.

No ofrece facturas ni contador de facturas pagables, aunque un dashboard obsoleto las incluya. Selección/POST solo EXPENSE; mensaje explícito de retirada del registro de pagos de facturas. El historial de pagos no se elimina y sigue en las APIs de consulta.

No implementa configuración, anticipos completos, conciliación, arqueo, cierre o anulación aunque API los soporte. Funciones y segregación de anticipos deciden permisos reales; gastos solo requieren los controles de ejecución, no aprobación. No hay orden bancaria externa. Errores visibles y saving deshabilita repetición; selección obsoleta por cambio entidad debe ser rechazada en API. [Flujo](../flows/payments.md).
