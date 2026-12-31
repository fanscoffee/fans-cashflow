# Páginas: inventario completo

**25 rutas UI**, sin parámetros dinámicos. `(auth)` y `(dashboard)` no forman parte de la URL. Cada ficha identifica carga, controles, permisos y flujo; los controles de paneles compartidos se detallan en su componente enlazado, sin duplicar formularios.

| URL | Ficha | Implementación |
|---|---|---|
| `/` | [Inicio](home.md) | `src/app/page.tsx` |
| `/login` | [Login](login.md) | `src/app/(auth)/login/page.tsx` |
| `/admin` | [Usuarios](admin.md) | `src/app/(dashboard)/admin/page.tsx` |
| `/admin/inventario` | [Inventario admin](admin-inventory.md) | `src/app/(dashboard)/admin/inventario/page.tsx` |
| `/admin/facturas` | [Facturas admin](admin-invoices.md) | `src/app/(dashboard)/admin/facturas/page.tsx` |
| `/admin/gastos` | [Gastos corrientes admin](admin-expenses.md) | `src/app/(dashboard)/admin/gastos/page.tsx` |
| `/admin/pagos` | [Pagos admin](admin-payments.md) | `src/app/(dashboard)/admin/pagos/page.tsx` |
| `/admin/equipo` | [Equipo admin](admin-team.md) | `src/app/(dashboard)/admin/equipo/page.tsx` |
| `/empleado` | [Turnos](employee.md) | `src/app/(dashboard)/empleado/page.tsx` |
| `/empleado/recepciones` | [Recepciones empleado](employee-receipts.md) | `src/app/(dashboard)/empleado/recepciones/page.tsx` |
| `/empleado/perfil` | [Perfil laboral](employee-profile.md) | `src/app/(dashboard)/empleado/perfil/page.tsx` |
| `/obrador/perfil` | [Perfil de Obrador](bakery-profile.md) | `src/app/(dashboard)/obrador/perfil/page.tsx` |
| `/socio` | [Dashboard](partner.md) | `src/app/(dashboard)/socio/page.tsx` |
| `/socio/fondo` | [Fondo](fund.md) | `src/app/(dashboard)/socio/fondo/page.tsx` |
| `/socio/historial-turnos` | [Historial](shift-history.md) | `src/app/(dashboard)/socio/historial-turnos/page.tsx` |
| `/socio/efectivo` | [Efectivo](cash.md) | `src/app/(dashboard)/socio/efectivo/page.tsx` |
| `/socio/inventario` | [Inventario socio](partner-inventory.md) | `src/app/(dashboard)/socio/inventario/page.tsx` |
| `/socio/facturas` | [Facturas socio](partner-invoices.md) | `src/app/(dashboard)/socio/facturas/page.tsx` |
| `/socio/gastos` | [Gastos corrientes socio](partner-expenses.md) | `src/app/(dashboard)/socio/gastos/page.tsx` |
| `/socio/pagos` | [Pagos socio](partner-payments.md) | `src/app/(dashboard)/socio/pagos/page.tsx` |
| `/socio/equipo` | [Equipo socio](partner-team.md) | `src/app/(dashboard)/socio/equipo/page.tsx` |
| `/gestoria` | [Gestoría](accounting.md) | `src/app/(dashboard)/gestoria/page.tsx` |
| `/gestoria/tickets` | [Tickets](tickets.md) | `src/app/(dashboard)/gestoria/tickets/page.tsx` |
| `/encargos` | [Encargos](orders.md) | `src/app/encargos/page.tsx` |
| `/cupones` | [Cupones](coupons.md) | `src/app/cupones/page.tsx` |

[Layouts y especiales](special-files.md) · [Componentes](../components/README.md) · [API](../api/README.md) · [Índice general](../README.md).

**Acceso común**: [proxy](../../src/proxy.ts) redirige sesiones/roles, pero ADMIN/PARTNER atraviesan todos los prefijos dashboard. No asumir que una ruta `/admin` hace innecesaria la autorización API. Cabecera y cierre de sesión en [AppHeader](../components/app-header.md).
