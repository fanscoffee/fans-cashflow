# Encargos, entrega y cupón

## CRUD y estados

`/encargos` → useOrders → GET por periodo, useOrderFilters búsqueda/estado/orden local. Alta OrderForm RHF/Zod → POST con cliente/teléfono/entrega/destino/comentario; cualquier sesión. Editar contenido/borrar solo G; borrar confirma y cascade de cupón.

Toggles pagado/entregado → PATCH con actualización optimista y rollback si falla. No registra pago contable ni venta monetaria. Formulario cancela sin escribir; éxito cierra y recarga, mensajes del hook.

## Generación al entregar

Transición false→true marca deliveredAt y llama [coupon-automation](../../src/lib/coupon-automation.ts) dentro de la transacción. Código único 4 caracteres alfanuméricos, orderId único; descuento de aplicación configurado (fallback 10%). No envía automáticamente mensaje.

Desentregar no borra/revoca cupón automáticamente. No inferir una campaña/cron de campos scheduledFor/nextAttemptAt existentes.

## Compartir

Gestores ven pendientes en página/campana. CouponShareButton genera texto:

- Web Share resuelto → POST compartir.
- Copiar → confirmar manualmente compartido.
- Abrir WhatsApp → POST al abrir, no verificación de envío.

Servidor exige encargo entregado y cupón no usado/estado compartible, fija SENT/sentAt/15 días. Repetir mantiene fechas; fallo visible. Cancelar Web Share no activa. El POST y la acción externa no forman una transacción: éxito visual no demuestra entrega al destinatario.

## Verificar y canjear

`/cupones` → POST validar `{code}` normalizado, consulta estado sin consumir. Válido permite botón canjear → POST, actualización condicional SENT/no usado/no vencido; competencia simultánea solo uno gana.

Usado/pendiente/caducado/no encontrado muestran estado apropiado. No se aplica descuento automáticamente a caja o pedido; el registro de uso es independiente de una venta.

## Notificaciones

Campana próximos hoy/mañana y pendientes de cupón; refresco de cupones 15 s/focus. Otros roles tienen count sin códigos. No hay push, email ni proveedor Meta desplegado observado.

[API](../api/orders-coupons.md) · [componentes](../components/orders-client.md).
