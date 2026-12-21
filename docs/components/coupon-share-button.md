# CouponShareButton

El [piloto modular](../modularization/README.md) oculta estas acciones si falta `coupons.share`; el endpoint vuelve a comprobar acceso y permiso en servidor.

Fuente: [`coupons/coupon-share-button.tsx`](../../src/components/coupons/coupon-share-button.tsx). Cliente en avisos/pendientes.

Props `coupon:PendingCoupon`, `onShared:()=>void`. Estado busy/canConfirm/feedback. Genera mensaje/descuento y enlace WhatsApp; no carga por efecto.

| Acción | Resultado |
|---|---|
| Web Share | `navigator.share`; al resolver POST compartir; cancelación no marca éxito |
| Copiar | Clipboard, feedback y confirmación explícita de compartido |
| Abrir WhatsApp | Enlace api.whatsapp.com/send; POST compartir al abrir, **sin verificar envío** |
| Confirmar compartido | POST `[coupon.id]/compartir`, activa vigencia y callback |

Solo gestores autorizados por API; busy evita repetición local, API repetir no prolonga vigencia. Fallo visible, no hay Meta SDK ni webhook. Portapapeles/share dependen navegador/contexto seguro. [Cupones](../flows/orders-coupons.md).
