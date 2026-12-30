# `/admin` — usuarios

Fuente: [`admin/page.tsx`](../../src/app/(dashboard)/admin/page.tsx). Cliente sin props; sesión + [AppHeader](../components/app-header.md).

Carga GET `/api/admin/users` al autenticar. Estado: usuarios/loading, mensajes, alta, usuario editando contraseña, clave nueva, guardado y revocación en curso. API exige ADMIN aunque el proxy deje pasar PARTNER.

| Control | Disparador → persistencia / resultado |
|---|---|
| Mostrar alta / cancelar | Alterna formulario local; cancelar no escribe |
| Crear usuario | RHF/Zod; POST users con nombre/email/clave/rol permitido; éxito resetea, cierra y recarga listado |
| Cambiar contraseña | Editor por usuario; PATCH `[userId]`; política compartida de 15 caracteres útiles y máximo 72 bytes UTF-8; auditoría sin clave/hash, mensaje y recarga |
| Reactivar | PATCH con `reactivate:true` y clave nueva; actualiza authVersion, no crea otra identidad |
| Revocar acceso | Confirmación y DELETE; revocación lógica solo de roles permitidos, invalida sesiones/passkeys; no borra historial |

Errores de validación/servidor visibles; botones por operación bloqueados. No permite revocar administradores indiscriminadamente. Campos etiquetados y tablas/listas; la restricción real está en [API acceso](../api/access.md). [Flujo](../flows/access.md).
