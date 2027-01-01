# Arquitectura

**Evolución:** el recorrido legacy descrito aquí sigue siendo la base. El piloto de [producto modular](modularization/README.md) añade `src/core/capabilities`, `src/modules/coupons` y `src/application`; las bibliotecas de cupones son ahora fachadas de compatibilidad. El dominio del piloto no importa ORM/framework, y `/cupones` pasa a composición servidor con comprobación de disponibilidad.

## Recorrido real

```mermaid
flowchart LR
  Browser["Páginas y componentes cliente"] -->|fetch JSON / multipart| API["src/app/api/**/route.ts"]
  Proxy["src/proxy.ts + auth"] --> Pages["Páginas protegidas"]
  Pages --> Browser
  API --> Auth["withAuth + controles del handler"]
  Auth --> Domain["src/lib: reglas y transacciones"]
  Domain --> Prisma["Prisma + PrismaPg + extensión uppercase"]
  Prisma --> DB["PostgreSQL"]
  API --> Storage["Supabase Storage privado"]
  Browser --> OCR["PDF.js / Tesseract locales"]
  Browser --> Share["Web Share / clipboard / WhatsApp"]
```

Confirmado en [app](../src/app), [componentes](../src/components), [proxy](../src/proxy.ts) y [prisma](../src/lib/prisma.ts). No hay Server Actions propias con `"use server"`; las mutaciones pasan por Route Handlers.

## Cliente, servidor y layouts

- Root layout servidor: metadatos, viewport, fuentes Geist y `lang="es"`.
- `Providers` es cliente y devuelve `null` antes de montar. Aunque haya un layout servidor, no se debe prometer contenido de aplicación visible antes de hidratar.
- La mayoría de páginas llevan `"use client"`. Las de recepciones del empleado y cupones son servidor y componen componentes cliente.
- Los componentes sin directiva —por ejemplo `SignInCard`, badges y listas de encargos— son importados desde la frontera cliente; **ausencia de directiva no los convierte en ejecución exclusivamente servidor**.
- `(auth)` añade un layout visual. `(dashboard)` es solo un grupo de rutas: **no tiene `layout.tsx`**. Cada pantalla monta su propio `AppHeader`.
- `/encargos/page.tsx` importa dinámicamente `orders-client.tsx` con `ssr: false`, desde un módulo cliente.
- No existen archivos propios `loading.tsx`, `error.tsx`, `not-found.tsx`, `template.tsx`, `default.tsx`, `global-error.tsx` ni páginas dinámicas. Los `[id]` y `[...nextauth]` pertenecen a la API.

Estas interpretaciones se contrastaron con las guías locales Next 16.3.4: `01-app/01-getting-started/{03-layouts-and-pages,05-server-and-client-components}.md` y `01-app/03-api-reference/03-file-conventions/{route,proxy}.md` bajo `node_modules/next/dist/docs/`.

Actualización de seguridad del 30-12-2026: Next 16.5.3; releída su guía instalada `app/api-reference/file-conventions/route.md`. Las rutas de documentación anteriores corresponden al contraste histórico, no a la distribución actual.

## Fronteras de navegación financiera

[Facturas admin](pages/admin-invoices.md) y [socio](pages/partner-invoices.md) montan únicamente `InvoicesPanel`. [Gastos admin](pages/admin-expenses.md) y [socio](pages/partner-expenses.md) montan `CurrentExpensesTracking` con el mismo `canAccess` ADMIN/PARTNER usado antes de separarlo. [AppHeader](components/app-header.md) enlaza las nuevas rutas desde Gestión, adaptando `/socio/gastos` a `/admin/gastos` para ADMIN.

El seguimiento continúa consumiendo `/api/pagos/gastos` y su configuración compartida; no hay endpoint `/api/gastos` ni almacenamiento nuevo. **Pagos operativo retirado (01-01-2027):** gastos anotados son salidas ya pagadas, no una deuda que necesite segunda ejecución. Sin PaymentsPanel, menú ni capability payments; las dos páginas servidor redirigen a Gastos. POST pagos/servicio devuelven 410 antes de DB y dashboard/documentos no derivan gastos pagables. Se conservan APIs compartidas, histórico/mantenimiento autorizado y controles de facturas/anticipos. El gasto de turno conserva ruta/lock/cálculo del fondo, sin nuevos movimientos. [Mapa financiero](PROJECT_CONTEXT.md#mapa-financiero-actual).

Esta separación no extrae un dominio ni añade una licencia independiente: los servicios siguen en `src/lib/payments.ts`. Solo Cupones tiene el perímetro modular implementado; no inferir módulos comercialmente desactivables a partir de carpetas o menús.

## Seguridad de acceso

[proxy.ts](../src/proxy.ts) envuelve `auth`: redirige sesión en `/` o `/login` al destino de rol; exige sesión para dashboards, gestoría, encargos y cupones. ADMIN/PARTNER pueden atravesar cualquier prefijo dashboard; BAKERY puede abrir exactamente `/obrador/perfil`, y se redirige de otros dashboards a encargos; EMPLOYEE solo al prefijo `/empleado`. Por tanto, `/admin` puede cargar para PARTNER pero sus endpoints devuelven no autorizado. Incorporar perfil a Obrador no le da acceso a caja o gestión.

La API no pasa por este matcher. [withAuth](../src/lib/with-auth.ts) devuelve 401 sin usuario; los permisos adicionales son explícitos y no uniformes. Hay lecturas de catálogo/recepciones para cualquier sesión, mientras la gestión de pagos usa asignaciones vigentes. Ver [API](api/README.md) y [flujo de acceso](flows/access.md).

`auth.ts` vuelve a consultar el usuario al evaluar JWT, conserva rol/email/nombre actuales y comprueba `authVersion`. La revocación no borra historial. Nuevos logins: cookie/JWT y corte absoluto de 8 horas; tokens anteriores reciben ventana transitoria al renovar cookie, sin exención perpetua. [rate-limit.ts](../src/lib/rate-limit.ts) usa memoria acotada por defecto o PostgreSQL configurable sobre Prisma/Supabase (backend no activado, tabla ya aplicada/verificada con autorización en la base configurada); si PostgreSQL elegido falla, deniega sin degradación. Redis retirado por decisión expresa, sin otro proveedor. Rutas propias comprueban origen de escrituras. Vinculación de passkey con cookie privada preparada, `off` por defecto. [Despliegue por fases](security-hardening.md).

## Carga de datos y estado

No hay caché de aplicación compartida tipo React Query ni contexto de dominio. Las páginas/paneles mantienen `useState`; `useEffect` carga datos y callbacks recargan tras guardar. Algunas peticiones cancelan con `AbortController` o booleano; otras no. No existe revalidación centralizada: dos paneles montados pueden quedarse desincronizados hasta recargar.

| Hook | Contrato y efecto |
|---|---|
| [useOrders](../src/hooks/useOrders.ts) | `({month?, year?} = {})`; espera sesión, devuelve lista, mensajes, permisos CRUD, `fetchOrders`, `createOrder`, `updateOrder`, `deleteOrder`, `toggleOrderStatus`, `clearMessages`. Borrado con confirmación; toggles optimistas con rollback |
| [useOrderFilters](../src/hooks/useOrderFilters.ts) | Recibe `Order[]`; búsqueda local nombre/teléfono, pagados/entregados, orden por fecha creación/entrega/nombre/teléfono. Estado inicial entrega ascendente. Tipo incluye `pending`, pero no implementa ese filtro |
| [useAutoLogout](../src/hooks/useAutoLogout.ts) | `enabled: boolean`; reinicia temporizador de 2 minutos con ratón, teclado, scroll y touch; `signOut` hacia `/login`; limpia listeners y timer. Activo para empleado en `/empleado` y `/empleado/perfil`, y Obrador en `/obrador/perfil`, no globalmente |

## Mapa de servicios y límites

Todos los módulos propios de `src/lib` quedan localizados aquí; las fichas enlazadas explican su uso, no reproducen dependencias externas.

| Módulos | Responsabilidad/símbolos principales | Detalle |
|---|---|---|
| `auth.ts`, `with-auth.ts`, `roles.ts`, `user-access.ts`, `webauthn.ts`, `rate-limit.ts` | Sesión, normalización, revocación, challenge y throttling | [Acceso](flows/access.md) |
| `prisma.ts`, `uppercase.ts`, `database-enums.ts`, `request-params.ts` | Adaptador, normalización recursiva y aliases de query/form | [Datos](data-model.md), [configuración](configuration.md) |
| `fund.ts`, `shift-fund.ts` | `calculateFund`, `calculateFundFinal`, `calculateTotalExpenses`, `lockShiftFund`, `recalculateShiftFundFinal` | [Turnos/fondo](flows/shifts-fund.md) |
| `money.ts` | `toN`, `sum`, `sub`, `toJSON`, `toFixed` para valores number/string/Decimal | [Reglas](business-rules.md) |
| `product-code.ts`, `product-input.ts`, `product-types.ts`, `product-pricing.ts` | Códigos, campos permitidos, comportamiento por tipo, margen/precios | [Catálogo](flows/catalog.md) |
| `inventory-permissions.ts`, `suppliers.ts` | Permisos especiales de borrado; `sanitizeSupplier` retira IBAN a otros roles | [Catálogo](flows/catalog.md) |
| `reception-input.ts`, `receptions.ts`, `receipt-amounts.ts` | Esquemas, catálogo/genérico, importes de albarán | [Recepciones](flows/receipts.md) |
| `physical-inventory-input.ts`, `physical-inventory-products.ts` | Esquema de conteo; `withSupplierNames` | [Conteos](flows/physical-counts.md) |
| `recipe-control.ts`, `recipe-costing.ts` | Creación/edición/activación y coste congelado | [Recetas](flows/production.md) |
| `inventory-ledger.ts`, `production-control.ts`, `production-calculations.ts` | Libro de stock, producción/merma, consumos y reversas | [Producción](flows/production.md) |
| `invoices.ts`, `invoice-ocr.ts` | Esquemas y `buildInvoiceAlerts`; parser heurístico de facturas | [Facturas](flows/invoices.md) |
| `document-ocr.ts`, `delivery-note-ocr.ts`, `shift-close-ticket.ts` | PDF/imagen local, albaranes y tickets | [Integraciones](integrations.md) |
| `accounting-invoices.ts`, `accounting-invoice-duplicates.ts`, `accounting-reconciliation.ts` | Capturas/impuestos, revisión de duplicados previa al guardado y construcción de factura desde albaranes | [Gestoría](flows/accounting.md) |
| `accounting-historical-report.ts`, `accounting-reconciliation-preflight.ts` | Funciones puras `buildHistoricalAccountingReport`/`buildReconciliationPreflightReport`, consumidas por scripts de informe | [Desarrollo](development.md) |
| `accounting-export.ts`, `csv.ts` | Excel servidor; `downloadCSV`/`downloadBlob` en navegador | [Exportaciones](flows/exports.md) |
| `payments.ts`, `payments-http.ts`, `payments-storage.ts` | Reglas de pagos, errores tipados, Storage | [Pagos](flows/payments.md) |
| `employee-profile.ts`, `employee-profile-service.ts`, `employee-profile-http.ts`, `employee-storage.ts` | Permisos/contratos/devengo, perfiles y jornadas/vacaciones, errores y PDFs privados | [Perfil laboral](flows/employee-profile.md) |
| `employee-team.ts`, `employee-schedule.ts`, `employee-schedule-service.ts` | Equipos por rol, semanas/bloques/minutos, cobertura exacta, publicación versionada independiente por equipo, filtros de propiedad y confirmación explícita de festivo trabajado | [Calendario](flows/employee-profile.md#calendario-semanal-publicado) |
| `current-expenses.ts`, `expense-receipts.ts` | Estados editables, exigencia de acreedor, etiquetas de justificantes | [Pagos](flows/payments.md) |
| `coupon-automation.ts`, `coupons.ts`, `coupon-validation.ts` | Programar, compartir/activar, consultar/canjear | [Encargos/cupones](flows/orders-coupons.md) |
| `constants.ts`, `browser-navigation.ts` | Meses, destinos, colores; `navigateWithReload` | [Cabecera](components/app-header.md), [login](pages/home.md) |

En cada fila las rutas parten de [`src/lib/`](../src/lib). Los contratos UI compartidos están en [`src/types/`](../src/types).

## Transacciones y consistencia

- Turnos y cambios de fondo/gastos usan bloqueo asesor PostgreSQL común; recalcular un gasto puede actualizar fondos de turnos posteriores.
- Pagos bloquean cuenta y documentos con `FOR UPDATE`, crean número por entidad, aplicaciones y movimiento en una transacción.
- Vinculación de gestoría bloquea captura, factura y albaranes; evita enlazar una recepción dos veces. El endpoint de sugerencias **sí puede persistir** un estado sugerido.
- Alta/edición de captura adquiere bloqueo asesor transaccional `(6432103, hashtext(clave))` por NIF/referencia normalizados, antes del cotejo/guardado, con `ReadCommitted`. Requiere revisión de duplicados y vuelve a avisar ante coincidencias nuevas. Usa el índice existente por NIF y compara referencias en aplicación; no introduce UNIQUE ni cubre escrituras externas. [Detalles](flows/accounting.md).
- Producción/merma: transacción de saldo y movimientos; stock insuficiente bloquea decrementos salvo excepción autorizada. Reversas guardan un movimiento opuesto.
- Adjuntos combinan Storage y PostgreSQL sin transacción distribuida; hay compensación al fallar metadata, pero no garantía de limpieza frente a cualquier fallo externo.
- Perfil laboral: mutaciones con bloqueo asesor por empleado, lecturas `RepeatableRead`, versiones para fecha/jornada, auditado con `AuditEvent` sin entidad de pagos. Nóminas con Storage separado y retirada lógica. No une turnos de caja con asistencia ni añade módulo comercial.
- Publicación de cuadrante: único equipo/lunes con revisión y festivos propios, lock `(6432105, hashtext(clave))` (`lunes` en Cafetería, `BAKERY:lunes` en Obrador), revisión esperada y locks de empleados en orden estable. Publicar no acredita asistencia ni sustituye el otro equipo; confirmarla en un festivo exige POST independiente bajo el mismo lock equipo/semana/empleado. Roles del equipo y acceso activo se comprueban bajo locks de cuenta. Los trabajadores se filtran en consultas servidor, no descargando equipo completo. Nueva migración de equipos aplicada/verificada con autorización el 31-12-2026, código aún local; no usar código antiguo para publicar tras crear semanas de Obrador.
- No generalizar estas garantías a todos los CRUD: hay comprobaciones previas fuera de transacción y errores no homogéneos.

## Errores y límites

`PaymentDomainError` → `paymentErrorResponse` produce `{error, code}` con estado HTTP; errores Zod → 400 y fallos desconocidos → 500. `InventoryDomainError` lleva mensaje/status; conciliación usa `ReconciliationError`. Varios CRUD devuelven `error.message` en 500. Muchas lecturas UI silencian errores y dejan vacío/datos previos; las fichas registran cada caso.

No se comprobó despliegue, políticas remotas, rendimiento ni navegación real. Véase [maintenance.md](maintenance.md).
