# API — acceso y usuarios

9 archivos. [Flujo](../flows/access.md) · [convenciones](README.md).

| URL | Métodos / acceso | Entrada → implementación y efecto | Fuente |
|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST; Auth.js | Exporta handlers de auth: credenciales, sesión, CSRF, logout y callbacks; no CRUD propio | [route](../../src/app/api/auth/[...nextauth]/route.ts) |
| `/api/auth/passkey-signin` | POST público limitado | `{challenge}` 16–512 → `signIn("passkey-credentials")`; token de challenge verificado previamente, sesión o 401/400/429 | [route](../../src/app/api/auth/passkey-signin/route.ts) |
| `/api/passkeys/authenticate` | POST público limitado | Email opcional → opciones WebAuthn y challenge persistido con TTL, credenciales disponibles cuando procede | [route](../../src/app/api/passkeys/authenticate/route.ts) |
| `/api/passkeys/verify` | POST público limitado | Credencial y challenge → validación de origen/RP/firma/contador y consumo del desafío; prepara token de signin, no autoriza por email solo | [route](../../src/app/api/passkeys/verify/route.ts) |
| `/api/passkeys/register` | GET, POST S | GET crea opciones/desafío de registro del usuario; POST valida credential/challenge y persiste Passkey | [route](../../src/app/api/passkeys/register/route.ts) |
| `/api/passkeys/list` | GET S | Lista metadatos de credenciales propias, no claves privadas | [route](../../src/app/api/passkeys/list/route.ts) |
| `/api/passkeys/[passkeyId]` | DELETE S + propiedad | Borra credencial propia; ajena/inexistente 404 | [route](../../src/app/api/passkeys/[passkeyId]/route.ts) |
| `/api/admin/users` | GET, POST A | Listado saneado; alta con nombre/email/password/rol permitido, hash bcrypt y unicidad de email; no registro público | [route](../../src/app/api/admin/users/route.ts) |
| `/api/admin/users/[userId]` | PATCH, DELETE A | PATCH clave y reactivate opcional; DELETE revoca lógicamente roles revocables. Cambia authVersion en transacción/limpia credenciales según acción, no borra actividad | [route](../../src/app/api/admin/users/[userId]/route.ts) |

Altas y cambios de contraseña usan [política compartida](../../src/lib/password-policy.ts): mínimo 15 caracteres útiles, límite 72 bytes UTF-8 y lista local básica; no afecta contraseñas de login existentes. Alta y reset generan auditoría transaccional sin credenciales. Alta normaliza email. No hay aún invitación, recuperación ni MFA obligatorio.

Límites de frecuencia en memoria por defecto (capacidad acotada), o Redis REST atómico con `AUTH_RATE_LIMIT_BACKEND=redis` y credenciales servidor. Redis elegido falla cerrado ante error y no se cambia a memoria. No está provisionado/activado aquí. `withAuth` y POST propios de passkeys comprueban Origin/cross-site; se permiten clientes sin Origin, sin sustituir controles de Auth.js.

WebAuthn usa challenge de 5 min, propósito y consumo; sesión JWT vuelve a contrastar usuario/authVersion. Nuevos logins: expiración de 8 horas y timestamp inicial para corte absoluto. Tokens previos reciben ventana transitoria al renovar cookie, nunca una exención perpetua de las renovaciones; mientras no se renuevan mantienen su expiración original. [Despliegue por fases](../security-hardening.md), [auth.ts](../../src/lib/auth.ts), [user-access.ts](../../src/lib/user-access.ts), [webauthn.ts](../../src/lib/webauthn.ts).
