# Providers

Fuente: [`src/app/providers.tsx`](../../src/app/providers.tsx). Cliente de infraestructura, usado por RootLayout. Props: `children: ReactNode`.

Estado de montaje; el único efecto lo habilita y, hasta entonces, devuelve null. Después monta SessionProvider y contenido dentro de un `div` con handler React `onInputCapture`; no instala listeners globales mediante otro efecto.

Transforma texto/search/tel/textarea a mayúsculas y reposiciona el cursor, colapsando la selección al punto calculado; excluye inputs técnicos y `data-preserve-input="true"`. No envía peticiones ni persiste por sí mismo. La normalización de Prisma es independiente: omitir transformación UI no garantiza case en DB. No ofrece controles visibles.

[Arquitectura](../architecture.md) · [índice](README.md).
