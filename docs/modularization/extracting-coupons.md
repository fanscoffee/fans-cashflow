# Extraer y reutilizar el piloto Cupones

## Qué se ha aislado realmente

API pública: [`src/modules/coupons/index.ts`](../../src/modules/coupons/index.ts). Runtime portable: `index.ts`, `contracts.ts`, `service.ts`. Sin imports de Next, React, Prisma, Auth.js, aliases Fans, Node crypto, entorno o proveedor de cobros.

Comprende emisión/reprogramación por entrega, pendientes con privacidad, activación al compartir, normalización, consulta por estado/caducidad y canje condicional. No es solo un parser movido.

**No incluye** UI React independiente, base de datos de otro producto, login ni mecanismo de envío WhatsApp. Son responsabilidades del anfitrión. El esquema Fans mantiene su FK a Order/User; extraer reglas no migra esos datos.

## API pública y contrato v1 interno

```ts
const coupons = createCouponModule({
  repository,
  requireCapability,
  generateCode,
  discountPercentage: 10,
  now: () => new Date(),
})
```

| Export / operación | Entrada / salida y permisos |
|---|---|
| `createCouponModule(options)` | Valida descuento entero 1–100 y devuelve servicio; no abre conexiones |
| `issueForOrder({orderId,deliveredAt})` | `coupons.access` + `coupons.issue`; registro emitido; reprograma solo si no compartido/usado/en envío; hasta 10 candidatos |
| `pending(canManage)` | `coupons.access`; gestor obtiene lista, otro actor solo count/lista vacía |
| `share(id,canManage)` | `coupons.access` + `coupons.share` y permiso gestor; id/sentAt/expiresAt, repetición no extiende vigencia |
| `lookup(code,now?)` | `coupons.access`; VALID/NOT_FOUND/USED/EXPIRED/PENDING con DTO compatible |
| `redeem(code,userId,now?)` | `coupons.redeem` + acceso de lookup; REDEEMED o resultado no válido; exige actor, compare-and-set |
| `normalizeCouponCode`, `expireCouponAt`, `COUPON_VALIDITY_DAYS` | Helpers puros; conserva vigencia actual de 15×24 horas |
| `CouponError` y tipos de contratos | Error con mensaje/status/code; host decide serialización |

`CouponRepository` ofrece diez operaciones concretas: findByCode, redeemIfActive, findForSharing, activateIfShareable, countPending, listPending, findByOrder, codeExists, reschedule y create. La identidad y el permiso `canManage` deben proceder del servidor; no pasarlos directamente desde un body.

## Instalación en otro proyecto

1. Copiar estos tres archivos conservando su index; o incorporarlos como paquete privado de workspace **cuando exista ese consumidor mantenido**. No requiere instalar una dependencia runtime.
2. Ajustar el import de la aplicación a esa entrada pública.
3. Implementar CouponRepository sobre su almacenamiento. Debe aportar unicidad de código/origen, activación y canje atómicos y el read model del origen de entrega/usuario.
4. Proporcionar generador adecuado al contrato actual, reloj y descuento. En Fans la generación aleatoria y la lectura de entorno siguen en `lib/coupons.ts`, fuera del dominio.
5. Proporcionar comprobador de capacidades de confianza. Debe denegar si no tiene acceso general y luego comprobar la operación.
6. Autenticar y resolver permisos en el transporte del nuevo anfitrión. No es obligatorio usar roles Fans ni Auth.js.
7. Conectar emisión a una entrega confirmada dentro de su unidad transaccional. Si el incentivo es opcional, omitir emisión cuando falte la capacidad, no entregar parcialmente.
8. Mantener adaptadores de UI/envío separados y ejecutar contratos/concurrencia sobre el almacenamiento elegido.

No copiar `src/application/adapters/coupon-prisma-repository.ts` si no se utiliza el esquema Fans. Sus consultas Order/User, enums, `nextAttemptAt` y `lastError` son traducciones anfitrionas.

## Demostración independiente ejecutable

[`fixtures/coupons-consumer`](../../fixtures/coupons-consumer) contiene:

- `main.ts`: consumidor que importa **solo el index público** y su repositorio local.
- `memory-repository.ts`: adaptador de ejemplo sin ORM; simula atomicidad en un proceso, no reemplaza constraints de producción.
- `tsconfig.json`: compilación ES2020/CommonJS estricta, sin tipos globales/aliases/Next; excluye los tests del módulo.

Desde la raíz, elegir una ruta temporal fuera del repositorio:

```sh
pnpm exec tsc -p fixtures/coupons-consumer/tsconfig.json --outDir /ruta/temporal/coupons-consumer
```

Después, con esa misma ruta:

```sh
node -e "require('/ruta/temporal/coupons-consumer/fixtures/coupons-consumer/main.js').runCouponScenario().then(console.log)"
```

El escenario emite, comprueba pendiente, comparte, valida y lanza dos canjes: exige uno solo exitoso y consulta final USED. No requiere base, servidor, fichero de entorno o credenciales.

La independencia de imports se comprueba por AST y compilación aislada, no por una etiqueta devuelta por el consumidor. Se comprobó con TypeScript instalado y Node 22; no se promete compatibilidad con todos los runtimes o versiones de TS.

## Integración actual en Fans

`src/application/coupons.ts` compone servicio, configuración y adaptador Prisma. Fachadas `lib/coupon-validation.ts`, `coupon-automation.ts` y helpers mantienen imports antiguos. Las cuatro rutas conservan sus URLs y contrato JSON.

La emisión usa el `tx` de la entrega; activación/canje conservan updateMany condicionales. No se corrigen las carreras legacy de emisión/select previo como efecto colateral. El tratamiento de excepciones de disponibilidad está en `application/coupon-http.ts`.

## Limitaciones conocidas de extracción

- Los mensajes de usuario del contrato actual son españoles y el read model incluye datos de encargo por compatibilidad. Otro producto debe revisar localización y privacidad; no se introduce una biblioteca i18n especulativa.
- El repositorio de memoria demuestra consumo, no bloqueo real PostgreSQL ni durabilidad.
- Los documentos existentes no se exportan/migran al copiar el módulo; el nuevo host decide persistencia, retención y origen de entrega.
- No se ha publicado paquete/versionado semántico ni se ha construido otra interfaz completa.

[Verificación](verification.md) · [Contratos del catálogo](module-catalog.md).
