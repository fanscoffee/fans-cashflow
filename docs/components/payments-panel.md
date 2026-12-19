# PaymentsPanel

Fuente: [`payments/payments-panel.tsx`](../../src/components/payments/payments-panel.tsx). Cliente sin props en pagos admin/socio; sesión/roles/enums.

Estado entidad, configuración/dashboard, documento seleccionado, loading/saving/mensajes y formulario fecha/medio/cuenta/importe. Efecto carga en paralelo GET configuración + dashboard por entidad.

| Control | Acción / condición |
|---|---|
| Entidad | Recarga cuentas/documentos; **no limpia necesariamente selección/medio anteriores** |
| Seleccionar documento | Prepara pendiente; solo una aplicación en este formulario |
| Autorizar/rechazar gasto | PATCH autorizar con ID sesión/updatedAt; rechazo usa motivo fijo de revisión |
| Registrar pago | POST pagos con entidad/fecha/medio/cuenta/acreedor y una aplicación; éxito limpia/recarga |
| Valores de pago | Importe numérico, cuenta/medio requeridos, pendiente mostrado; servidor valida con Decimal |

No implementa configuración, anticipos completos, conciliación, arqueo, cierre o anulación aunque API los soporte. Funciones y segregación deciden permisos reales. No hay orden bancaria externa. Errores visibles y saving deshabilita repetición; selección obsoleta por cambio entidad debe ser rechazada en API. [Flujo](../flows/payments.md).
