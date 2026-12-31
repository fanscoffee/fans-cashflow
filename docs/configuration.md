# Configuración y dependencias

## Variables de entorno

Solo nombres y finalidad; no se ha leído `.env` ni se copian valores de ejemplo.

| Variable | Lectura y finalidad |
|---|---|
| `DATABASE_URL` | Conexión runtime PostgreSQL en `src/lib/prisma.ts` |
| `DIRECT_URL` | Conexión para Prisma CLI y scripts de informes/preflight según su configuración; revisar fallback de cada script |
| `AUTH_SECRET` | Secreto principal de Auth.js |
| `NEXTAUTH_SECRET` | Respaldo si falta AUTH_SECRET; en producción se exige secreto de al menos 32 caracteres |
| `NEXTAUTH_URL` | Origen de WebAuthn: hostname como RP_ID y origen esperado; validación estricta de URL en producción |
| `AUTH_RATE_LIMIT_BACKEND` | `memory` predeterminado; `postgres` reutiliza Prisma/Supabase, exige migración propia y falla cerrado ante error. No activado automáticamente; Redis retirado |
| `PASSKEY_BROWSER_BINDING` | `off` predeterminado conserva login; `required` exige cookie privada en verificación/canje de passkey, incluido proveedor Auth.js. Probar navegadores antes de activar |
| `PAYROLL_ACCESS_MODE` | `legacy` predeterminado conserva ADMIN/PARTNER; `restricted` exige responsables confirmados. Cualquier otro valor falla cerrado |
| `PAYROLL_MANAGER_USER_IDS` | IDs nominativos ADMIN/PARTNER separados por comas, solo servidor. No concede gestión a EMPLOYEE/BAKERY ni sustituye propiedad |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto para Storage y helpers SSR/browser |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública de helpers Supabase, no usada por la autenticación principal Auth.js |
| `SUPABASE_SERVICE_ROLE_KEY` | Credencial **solo servidor** para archivos privados; jamás prefijar NEXT_PUBLIC ni pasarla a cliente |
| `COUPON_DISCOUNT_PERCENTAGE` | Descuento de cupones; fallback de aplicación 10% |
| `NODE_ENV` | Cache del cliente Prisma, secreto/origen y cabeceras de producción, comportamiento framework |

Referencias: [auth.ts](../src/lib/auth.ts), [prisma.ts](../src/lib/prisma.ts), [webauthn.ts](../src/lib/webauthn.ts), [Storage](../src/lib/payments-storage.ts), [cupones](../src/lib/coupons.ts), [prisma.config.ts](../prisma.config.ts).

No añadir variables de Meta/cron por el nombre de una guía: no se observó implementación de ese circuito.

Perfil laboral reutiliza URL/credencial servidor de Storage, pero necesita un depósito **privado** separado `employee-documents` (PDF hasta 6 MiB). La aplicación rechaza un bucket público o inexistente. No usar `payment-documents`, ni conceder políticas de lectura generales. También requiere la nueva migración; [activación paso a paso](flows/employee-profile.md#activación-segura).

Prisma runtime ajusta el parámetro pgbouncer para el pooler Supabase transaccional reconocido en `prisma.ts`. La CLI prioriza DIRECT_URL, después DATABASE_URL y finalmente un destino local de respaldo; no asumir que CLI/runtime conectan al mismo destino sin revisar configuración.

Contadores de autenticación: migración aplicada/verificada por petición expresa el 30-12-2026 en la base configurada (44 al día), sin modificar `.env` ni variables remotas. `memory`/vinculación `off` siguen predeterminados; no activar controles por el mero hecho de desplegar código. Confirmar destino de Vercel y validar cambios de configuración por separado.

## Archivos de configuración

| Fuente | Efecto |
|---|---|
| [package.json](../package.json), [pnpm-lock.yaml](../pnpm-lock.yaml) | Scripts, dependencias/rangos, resolución fijada |
| [mise.toml](../mise.toml) | Node 22.13.1 y pnpm 10.34.9 |
| [next.config.ts](../next.config.ts) | CSP y cabeceras globales |
| [tsconfig.json](../tsconfig.json) | Modo estricto, alias `@/*` y plugins Next |
| [prisma.config.ts](../prisma.config.ts) | Esquema/migraciones y datasource CLI |
| [vitest.config.ts](../vitest.config.ts) | jsdom, setup, alias y cobertura V8 |
| [vitest.postgres.config.mts](../vitest.postgres.config.mts) | Suite SQL separada; solo destino local con nombre reservado y base vacía, sin Storage. `pnpm test:postgres:local` crea el destino temporal sin usar `.env` |
| [eslint.config.mjs](../eslint.config.mjs) | Reglas Next/TypeScript e ignores |
| [postcss.config.mjs](../postcss.config.mjs) | Tailwind 4 |

Antes de copiar una API Next de memoria, leer la guía instalada en `node_modules/next/dist/docs/`; [AGENTS.md](../AGENTS.md) es aplicable.

## Cabeceras y archivos OCR

CSP permite recursos locales, `data:`/`blob:` para imágenes, workers locales/blob, WASM y conexiones a Supabase; no permite CDN OCR externo. `unsafe-eval` solo fuera de producción; sí permanece `unsafe-inline`. Producción añade upgrade de peticiones y HSTS. Se deniegan frames, micrófono, geolocalización y cámara mediante Permissions-Policy; se permite WebAuthn propio.

**Limitación**: el formulario de cierre ofrece captura de foto, pero la política `camera=()` puede afectar el acceso según el mecanismo/navegador; no se probó en dispositivos. `capture` en input no equivale necesariamente a `getUserMedia`.

Los workers/modelos bajo `public` deben desplegarse con la aplicación. La lectura PDF usa su worker local; no cambiar rutas sin revisar [document-ocr.ts](../src/lib/document-ocr.ts).

## Dependencias que requieren preservar decisiones

- Prisma 7 usa adaptador pg, no inicialización de versiones antiguas; `postinstall` genera cliente.
- SimpleWebAuthn se instala explícitamente en versiones 14; overrides retiran las versiones transitivas de Auth.js.
- `write-excel-file` está fijado y se usan utilidades internas para workbook; probar exportación si se actualiza.
- Hay overrides de seguridad y un patch local para `node-fetch@2.7.0`; no borrarlos sin revisar motivo/lockfile.
- No existe cliente bancario/Meta WhatsApp activo ni servicio OCR remoto.

Refuerzo local del 30-12-2026: Next/config 16.5.3, sharp 0.35.6, Zod 4.6.7 y Vitest 4.1.12, con overrides transitivos revisados. Dependabot y workflow de audit preparados sin scripts de instalación ni secretos; no se afirma su ejecución remota. [Guía de activación, MFA pendiente y checklist organizativa](security-hardening.md).

Volver: [índice](README.md) · [desarrollo](development.md).
