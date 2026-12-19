# `/login` — contraseña y passkey

Fuente: [`(auth)/login/page.tsx`](../../src/app/(auth)/login/page.tsx). Cliente; [AuthLayout](special-files.md) y [SignInCard](../components/sign-in-card.md). Sin parámetros propios.

Estado: RHF/Zod, error/loading de contraseña, disponibilidad WebAuthn y error/loading de passkey.

| Acción | Implementación |
|---|---|
| Entrar con contraseña | `signIn`, GET sesión y `router.push` al destino de rol |
| Entrar con biometría/passkey | POST authenticate con email opcional → `startAuthentication` → POST verify → POST passkey-signin → GET sesión → navegación |
| Cancelar aviso del dispositivo | Manejado como fallo/cancelación del flujo; no crea sesión |

Controles deshabilitados durante petición; mensajes separados de passkey. Solo muestra alternativa si navegador soporta credenciales públicas. No registra passkeys aquí: [PasskeyManager](../components/passkey-manager.md). No comparte el polling/recarga de `/`. [Acceso completo](../flows/access.md).
