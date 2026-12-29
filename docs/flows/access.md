# Acceso, credenciales y administración

## Contraseña

Disparador: submit en [`/`](../pages/home.md) o [`/login`](../pages/login.md); público. Email/contraseña validados por formulario → `signIn("credentials", redirect:false)` → handlers Auth.js → [auth.ts](../../src/lib/auth.ts), consulta User/bcrypt/estado de acceso → JWT.

Éxito consulta sesión y navega al destino de rol. `/` intenta hasta 10 consultas de sesión y recarga completa; `/login` usa router.push. Fallo visible conserva formulario; submit bloqueado mientras carga. No hay alta pública ni email de recuperación.

## Passkey

1. `/login` comprueba soporte y POST authenticate con email opcional.
2. Servidor guarda WebAuthnChallenge de propósito autenticación/TTL 5 minutos.
3. Navegador solicita credencial al dispositivo.
4. POST verify valida desafío/origen/RP/credencial, actualiza contador y estado de desafío.
5. POST passkey-signin canjea token de challenge a sesión Auth.js.

Cancelar dispositivo no registra éxito ni debe marcarse como login. Rate limit por proceso; errors 400/401/429 según fase. No se persistió ninguna credencial durante esta revisión.

## Registro/borrado propios

PasskeyManager desde empleado/socio: GET register genera desafío de registro → dispositivo → POST register guarda Passkey asociada al usuario. Lista recargada tras éxito. DELETE passkeyId exige propiedad; ajena retorna 404. Confirmación previa al borrado. No afecta historial de turnos.

## Sesión y salida

Proxy redirige pantallas por rol; `withAuth` en API exige user.id. JWT vuelve a contrastar User/authVersion; no asumir que la sesión contiene permisos perpetuos. Cabecera llama signOut; `useAutoLogout` se activa para EMPLOYEE en `/empleado` y `/empleado/perfil`, 2 minutos sin actividad.

## Administración

ADMIN en `/admin`: alta → POST users → hash/cuenta → recarga. Cambiar clave/reactivar → PATCH userId; DELETE revoca lógicamente solo roles admitidos. Operaciones de acceso actualizan authVersion/credenciales según acción y controlan estado previo en transacción. No borran usuario ni sus registros de negocio.

Cambiar pantalla/cancelar editor no escribe; confirmar revocación sí invalida accesos. Se comprueba mínimo de clave y truncado bcrypt; no copiar fixtures/cuentas seed en docs.

Fuentes y métodos: [API acceso](../api/access.md), [user-access.ts](../../src/lib/user-access.ts), [proxy.ts](../../src/proxy.ts), [roles.ts](../../src/lib/roles.ts).
