# `/encargos`

Fuente: [`encargos/page.tsx`](../../src/app/encargos/page.tsx). Cliente; importa [`orders-client.tsx`](../../src/app/encargos/orders-client.tsx) dinámicamente con SSR desactivado.

Sin parámetros/estado propios. [OrdersPage y FilterBar](../components/orders-client.md) concentran cabecera, mes/año, búsqueda/estado, lista/cards, alta/edición, pagado/entregado, pendientes/anteriores, CSV y mensajes.

Cualquier sesión; ADMIN/PARTNER editan datos/borran, otros solo alta y estados. Entregar genera cupón; un toggle no envía WhatsApp automáticamente. [Encargos y cupones](../flows/orders-coupons.md).
