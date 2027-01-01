# AppHeader

El [piloto de cupones](../modularization/README.md) añade filtrado por disponibilidad del cliente en navegación principal, grupos y links explícitos, tanto móvil como escritorio. También condiciona los avisos de cupones; los de encargos siguen funcionando.

Gestión incluye **Gastos corrientes**, separado de Facturas: `/admin/gastos` para ADMIN y `/socio/gastos` para PARTNER/SOCIO, en menú de escritorio y móvil. No se ofrece a empleado/obrador.

**01-01-2027:** Pagos se retira de Gestión, móvil/escritorio y enlaces explícitos antiguos (`/admin/pagos`, `/socio/pagos`). Es una decisión de producto, no un toggle comercial. Sus URLs redirigen a Gastos; la cabecera no añade permisos ni ejecuta pagos.

Perfil laboral añade **Perfil** (`/empleado/perfil`) al menú del empleado y **Gestión → Equipo** (`/admin/equipo` o `/socio/equipo`) a gestores, móvil/escritorio. Turno permanece activo solo en `/empleado`, no al navegar al perfil. La API sigue verificando propiedad/rol.

Obrador (`BAKERY`/`OBRADOR`) incorpora **Perfil** en `/obrador/perfil`, móvil/escritorio, conservando Encargos/Cupones sin enlaces a Turno, Recepciones o Equipo. La página reutiliza el perfil completo con consulta propia; no amplía gestión ni cambia el destino tras iniciar sesión (`/encargos`).

Fuente: [`app-header.tsx`](../../src/components/app-header.tsx). Cliente, compartido por dashboards/encargos/cupones. Props: `title:string`, `subtitle?:string`, `links?:HeaderLink[]`.

Dependencias: sesión, pathname, roles y NotificationBell. Estado: menú móvil y grupo desplegado. Efectos/listeners cierran por click exterior/Escape; enlace activo se deriva de pathname.

Acciones: logo/enlaces navegan; grupos abren submenú, menú móvil alterna panel; cerrar sesión llama Auth.js. Navegación depende de rol y links explícitos; no añade permisos API. Campana muestra encargos/cupones según capacidades.

Usa botones/links, etiquetas y estados expandidos de navegación. Cerrar menú no modifica datos. Fuente de destinos en `getNavigation`; no inventar páginas para cada subvista de inventario. [NotificationBell](notification-bell.md) · [acceso](../flows/access.md).
