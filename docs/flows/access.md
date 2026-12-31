# Acceso, credenciales y administración

## Contraseña

Disparador: submit en [`/`](../pages/home.md) o [`/login`](../pages/login.md); público. Email/contraseña validados por formulario → `signIn("credentials", redirect:false)` → handlers Auth.js → [auth.ts](../../src/lib/auth.ts), consulta User/bcrypt/estado de acceso → JWT.

Éxito consulta sesión y navega al destino de rol. `/` intenta hasta 10 consultas de sesión y recarga completa; `/login` usa router.push. Fallo visible conserva formulario; submit bloqueado mientras carga. No hay alta pública ni email de recuperación. Altas/cambios nuevos exigen la política compartida de 15 caracteres útiles y máximo 72 bytes; el login conserva contraseñas anteriores para no bloquear usuarios. No se ha impuesto MFA.

## Passkey

1. `/login` comprueba soporte y POST authenticate con email opcional.
2. Servidor guarda WebAuthnChallenge de propósito autenticación/TTL 5 minutos.
3. Navegador solicita credencial al dispositivo.
4. POST verify valida desafío/origen/RP/credencial, actualiza contador y estado de desafío.
5. POST passkey-signin canjea token de challenge a sesión Auth.js.

Cancelar dispositivo no registra éxito ni debe marcarse como login. Rate limit en memoria por defecto o PostgreSQL configurable sobre Prisma/Supabase, sin degradación a memoria cuando el backend elegido falla; errors 400/401/429 según fase. Migración aditiva de tabla distribuida **aplicada/verificada con autorización en la base configurada**, pero backend **sin activar**; Redis retirado por decisión expresa de no añadir proveedores. POST propios verifican origen; SameSite/CSRF de Auth.js permanecen.

Vinculación del navegador preparada con `PASSKEY_BROWSER_BINDING=required`, por defecto **off**: opciones emite challenge con MAC y cookie HttpOnly; verify y signin, incluido proveedor Auth.js, exigen el navegador emisor. Se reutiliza el secreto actual, TTL/consumo actuales y formato de passkeys. No hay migración para esta opción, pero sí pruebas de navegadores/rollout pendientes antes de activarla. Opciones normaliza email y devuelve éxito sin caché. No se elimina todavía el flujo sin email. [Plan y reversión sin tocar cuentas](../security-hardening.md).

## Registro/borrado propios

PasskeyManager desde empleado/socio: GET register genera desafío de registro → dispositivo → POST register guarda Passkey asociada al usuario. Lista recargada tras éxito. DELETE passkeyId exige propiedad; ajena retorna 404. Confirmación previa al borrado. No afecta historial de turnos.

## Sesión y salida

Proxy redirige pantallas por rol; `withAuth` en API exige user.id y rechaza escrituras cross-site. JWT vuelve a contrastar User/authVersion; no asumir permisos perpetuos. Las sesiones nuevas tienen duración y corte absoluto de 8 horas desde login; refrescar no amplía ese instante. Tokens antiguos sin timestamp reciben una ventana transitoria persistida al renovar cookie, sin cierre masivo ni exención perpetua; hasta renovar siguen sujetos a su expiración original. Cabecera llama signOut; `useAutoLogout` se activa para EMPLOYEE en `/empleado` y `/empleado/perfil` y para BAKERY en `/obrador/perfil`, 2 minutos sin actividad del navegador, no cierre global por inactividad en servidor.

Obrador conserva `/encargos` como destino inicial y añade Perfil en `/obrador/perfil`. Proxy habilita ese destino exacto, no el turno del empleado ni gestión de Equipo. EMPLOYEE/BAKERY solo leen su perfil/nóminas/horario; los permisos se verifican también en servidor, aunque un cliente altere rutas, equipo o `userId`. [Perfil de Obrador](../pages/bakery-profile.md).

## Administración

ADMIN en `/admin`: alta → POST users → hash/cuenta → recarga. Cambiar clave/reactivar → PATCH userId; DELETE revoca lógicamente solo roles admitidos. Operaciones de acceso actualizan authVersion/credenciales según acción y controlan estado previo en transacción. No borran usuario ni sus registros de negocio.

Cambiar pantalla/cancelar editor no escribe; confirmar revocación sí invalida accesos. Alta y reset de contraseña se auditan en la misma transacción sin secreto/hash. Email nuevo se normaliza; política de claves compartida UI/API, sin verificación global de claves filtradas. No copiar fixtures/cuentas seed en docs.

Fase actual: Auth.js conservado, repositorio público y RRHH nominativo preparado sin cambiar los accesos actuales. MFA exigible, invitaciones y recuperación siguen pendientes del plan de transición y participación de usuarios. [Activación y límites](../security-hardening.md).

Fuentes y métodos: [API acceso](../api/access.md), [user-access.ts](../../src/lib/user-access.ts), [proxy.ts](../../src/proxy.ts), [roles.ts](../../src/lib/roles.ts).
