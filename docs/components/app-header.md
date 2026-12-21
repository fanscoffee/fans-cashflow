# AppHeader

El [piloto de cupones](../modularization/README.md) añade filtrado por disponibilidad del cliente en navegación principal, grupos y links explícitos, tanto móvil como escritorio. También condiciona los avisos de cupones; los de encargos siguen funcionando.

Gestión incluye **Gastos corrientes**, separado de Facturas: `/admin/gastos` para ADMIN y `/socio/gastos` para PARTNER/SOCIO, en menú de escritorio y móvil. No se ofrece a empleado/obrador.

Fuente: [`app-header.tsx`](../../src/components/app-header.tsx). Cliente, compartido por dashboards/encargos/cupones. Props: `title:string`, `subtitle?:string`, `links?:HeaderLink[]`.

Dependencias: sesión, pathname, roles y NotificationBell. Estado: menú móvil y grupo desplegado. Efectos/listeners cierran por click exterior/Escape; enlace activo se deriva de pathname.

Acciones: logo/enlaces navegan; grupos abren submenú, menú móvil alterna panel; cerrar sesión llama Auth.js. Navegación depende de rol y links explícitos; no añade permisos API. Campana muestra encargos/cupones según capacidades.

Usa botones/links, etiquetas y estados expandidos de navegación. Cerrar menú no modifica datos. Fuente de destinos en `getNavigation`; no inventar páginas para cada subvista de inventario. [NotificationBell](notification-bell.md) · [acceso](../flows/access.md).
