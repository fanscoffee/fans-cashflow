# CouponVerifier

El [piloto modular](../modularization/README.md) condiciona la acción de canje a `coupons.redeem`; la página servidor exige acceso al módulo y las APIs comprueban sus capacidades independientemente.

Fuente: [`coupons/coupon-verifier.tsx`](../../src/components/coupons/coupon-verifier.tsx). Cliente sin props en `/cupones`.

Estado código/result/checking/redeeming. Submit consulta POST validar; muestra válido/pendiente/caducado/usado/no encontrado y descuento/fecha cuando procede. Acción canjear separada hace POST canjear y actualiza resultado.

Inputs normalizados en servidor; no confiar en resultado anterior para usar cupón. Canje atómico puede perder carrera y devuelve nuevo estado/error. Botones disabled mientras consulta/canje; mensajes con estilo/etiqueta, no solo color. No crea una venta ni aplica descuento monetario a caja. [Flujo](../flows/orders-coupons.md).
