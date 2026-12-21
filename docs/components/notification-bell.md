# NotificationBell y OrderCard

Con el [piloto modular](../modularization/README.md), la disponibilidad de Cupones se comprueba además de las props: sin capacidad no consulta pendientes, ni programa su refresco. Los encargos próximos se mantienen.

Fuente: [`notification-bell.tsx`](../../src/components/notification-bell.tsx). Cliente de AppHeader. Props: `upcomingOrders?:Order[]`, `canManageCoupons=false`, `canSeeCouponNotifications=false`.

Estado: encargos, lista/count de cupones, abierto y loading de ambas cargas. GET upcoming si necesita datos; GET pendientes al refrescar, cada 15 s y al recuperar foco; limpia intervalo/listeners. No se debe generalizar este polling a toda la aplicación.

Acción campana abre panel y refresca datos; botón cerrar o click en fondo lo cierran. Agrupa entregas hoy/mañana y pendientes de cupón; compartir delega a CouponShareButton, no cambia estado de encargo. No gestores pueden recibir count sin códigos. No se observó listener Escape ni focus trap en este modal; botón con identificación accesible.

## OrderCard

Prop `order:Order`; tarjeta de aviso con cliente, teléfono, entrega/destino y estado. Sin estado/efectos/HTTP propios; no es el componente `OrderCards` del listado. Datos personales solo en runtime, no en documentación.

[Encargos/cupones](../flows/orders-coupons.md).
