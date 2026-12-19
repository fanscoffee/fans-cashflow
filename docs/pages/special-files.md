# Layouts, proveedor y convenciones especiales

| Archivo | Componente/contrato | Efecto |
|---|---|---|
| [`src/app/layout.tsx`](../../src/app/layout.tsx) | `RootLayout({children:ReactNode})`, servidor | HTML lang es, fuentes, globals, metadata/viewport, Providers |
| [`src/app/(auth)/layout.tsx`](../../src/app/(auth)/layout.tsx) | `AuthLayout({children:ReactNode})`, servidor | Marco visual de login, sin consulta/permiso propio |
| [`src/app/providers.tsx`](../../src/app/providers.tsx) | [Providers](../components/providers.md), cliente | Montaje, SessionProvider, normalización de inputs |
| [`src/app/encargos/orders-client.tsx`](../../src/app/encargos/orders-client.tsx) | [OrdersPage/FilterBar](../components/orders-client.md), cliente | Aplicación de encargos cargada dinámicamente |
| [`src/proxy.ts`](../../src/proxy.ts) | Wrapper auth | Redirecciones por sesión/rol en rutas seleccionadas |
| [`src/app/globals.css`](../../src/app/globals.css) | Estilos Tailwind y clases ui | Responsive, overlays, diálogos/menús; no lógica de autorización |

No hay layout `(dashboard)` ni archivos propios loading/error/not-found/template/default/global-error. No hay páginas UI dinámicas. Por tanto no existe un boundary personalizado que garantice recuperación de cualquier excepción UI: cada panel lleva su propio loading/error.

Los layouts no tienen acciones, estado ni efectos cliente propios. `children` es contenido compuesto; Providers añade efectos documentados aparte. [Arquitectura](../architecture.md).
