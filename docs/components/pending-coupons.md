# PendingCoupons

Fuente: [`coupons/pending-coupons.tsx`](../../src/components/coupons/pending-coupons.tsx). Cliente sin props.

Estado coupons/canManageCoupons/loading; efecto GET pendientes. Si gestor, muestra lista y CouponShareButton; otro rol no recibe códigos de pendientes. Callback onShared recarga.

No hay job automático de envío en este componente. Fallos de lectura tienen manejo limitado; vacío no garantiza ausencia de pendientes si la petición falla. Controles de compartir delegados y estados de carga. [Compartir](coupon-share-button.md).
