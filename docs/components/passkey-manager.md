# PasskeyManager

Fuente: [`passkey-manager.tsx`](../../src/components/passkey-manager.tsx). Cliente sin props, usado en empleado y socio.

Estado: credenciales, loading/registering, mensajes y soporte del navegador. Efecto carga GET `/api/passkeys/list`.

| Acción | Ejecución |
|---|---|
| Registrar | GET register → `startRegistration` → POST register con credential/challenge → recarga lista |
| Eliminar | Confirmación → DELETE `[passkeyId]` → recarga |

Sesión y propiedad validadas por servidor. Falta de soporte/error/cancelación del dispositivo se muestra sin asumir registro exitoso. Botones bloqueados al registrar; puede manejar varias credenciales. No permite administrar passkeys de otros usuarios. [Acceso](../flows/access.md).
