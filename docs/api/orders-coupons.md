# API — encargos y cupones

7 archivos. [Flujo](../flows/orders-coupons.md) · [convenciones](README.md).

Las cuatro rutas de cupones conservan contratos y permisos; ahora comprueban también la [capacidad del cliente](../modularization/commercial-capabilities.md) después de autenticar. Sin ella responden 403 antes de consultar/persistir. Encargos no incluye códigos ni emite cupones sin disponibilidad; el borrado que afectaría cupones retenidos se bloquea.

| URL | Métodos / acceso | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/encargos` | GET, POST S | GET periodo opcional; POST cliente/teléfono/fecha/comentario/destino, valida y crea; no importe | [route](../../src/app/api/encargos/route.ts) |
| `/api/encargos/[orderId]` | PATCH S; DELETE G | Cualquier sesión alterna isPaid/isDelivered; campos de contenido solo gestores. Entregado false→true fecha + cupón en transacción. DELETE elimina encargo/cupón cascade | [route](../../src/app/api/encargos/[orderId]/route.ts) |
| `/api/encargos/upcoming` | GET S | Próximos de hoy/mañana para notificaciones; no un job recordatorio externo | [route](../../src/app/api/encargos/upcoming/route.ts) |
| `/api/cupones/pendientes` | GET S | Gestores lista/códigos de entregados pendientes; otros alcance limitado/count. No envía | [route](../../src/app/api/cupones/pendientes/route.ts) |
| `/api/cupones/[couponId]/compartir` | POST G | Exige entregado/no usado/estado compartible; marca SENT + sentAt/caducidad, repetición idempotente sin prolongar | [route](../../src/app/api/cupones/[couponId]/compartir/route.ts) |
| `/api/cupones/validar` | POST S | `{code}` normalizado → estado y datos permitidos; no consume | [route](../../src/app/api/cupones/validar/route.ts) |
| `/api/cupones/canjear` | POST S | `{code}` → updateMany condicional válido/no usado, fija usedAt/usedById una vez | [route](../../src/app/api/cupones/canjear/route.ts) |

Cupones vigentes 15 días desde compartir, descuento configurado por aplicación, no por default histórico de schema. Desentregar no revoca automáticamente; compartir no prueba envío real.
