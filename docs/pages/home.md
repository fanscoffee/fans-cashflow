# `/` — acceso principal

Fuente: [`src/app/page.tsx`](../../src/app/page.tsx). Cliente, sin props/parámetros URL. [SignInCard](../components/sign-in-card.md) aporta marco/logo; layout raíz y Providers.

Estado: formulario RHF/Zod de email/contraseña, error y loading. No tiene biometría. El proxy envía sesiones existentes al destino de rol.

| Acción | Ejecución y resultado |
|---|---|
| Escribir email/contraseña | Validación de formulario; contraseña preserva case |
| Entrar / submit | `signIn("credentials", redirect:false)`; error visible o consulta sesión hasta 10 veces con pausas de 200 ms |
| Sesión disponible | `navigateWithReload` al destino de rol, no solo navegación SPA |
| Fallo | Conserva formulario y mensaje; loading bloquea repetición |

No hay registro público ni recuperación por email. Inputs etiquetados y submit de formulario; validación no equivale a autorización. [Flujo de acceso](../flows/access.md).
