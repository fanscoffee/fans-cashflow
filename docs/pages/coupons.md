# `/cupones`

Fuente: [`cupones/page.tsx`](../../src/app/cupones/page.tsx). Cliente sin estado propio; [AppHeader](../components/app-header.md), [CouponVerifier](../components/coupon-verifier.md) y [PendingCoupons](../components/pending-coupons.md).

Sesión requerida. Consultar/canjear son operaciones explícitas distintas; gestores ven códigos pendientes y acciones de compartir, otros reciben el alcance limitado de la API. Carga, estado válido/pendiente/caducado/usado y errores en los componentes.

Canjear registra uso; no aplica un descuento a una venta ni mueve caja. [Flujo](../flows/orders-coupons.md).
