# Diagnóstico de arquitectura actual

## Alcance y evidencia

**Observado antes del piloto:** 19 páginas, 2 layouts, 94 Route Handlers, 47 archivos de componentes, 3 hooks, 50 bibliotecas y 58 modelos/40 migraciones. Se contrastaron los inventarios de [páginas](../pages/README.md), [API](../api/README.md), [componentes](../components/README.md) y [datos](../data-model.md) con `src` y `prisma`.

No hay Server Actions propias. La UI cliente llama a handlers Next; las reglas están repartidas entre handlers, `src/lib` y formularios. No existe workspace de paquetes ni API pública de dominios. `@/*` apunta a todo `src`: una dependencia no queda limitada por estar en una carpeta.

Fuentes principales: [package.json](../../package.json), [tsconfig](../../tsconfig.json), [esquema](../../prisma/schema.prisma), [prisma](../../src/lib/prisma.ts), [proxy](../../src/proxy.ts), [withAuth](../../src/lib/with-auth.ts).

## Clasificación comprobada

| Clasificación | Elementos actuales | Tratamiento propuesto |
|---|---|---|
| Núcleo mínimo | Identidad requerida por handlers; no hay núcleo modular formal | Contexto de cliente y resolución de capacidades; no mover caja, roles concretos, OCR o todo `lib` al núcleo |
| Negocio | Caja/turnos, catálogo/proveedores, recepciones, conteos, producción, facturas, capturas, pagos, encargos y cupones | Límites en [catálogo](module-catalog.md) |
| Interfaz compartida | Estilos `ui-*` en globals; formularios nativos, menús y algunos auxiliares locales | Reutilizar solo primitivas realmente iguales; ProductCombobox, ShiftCard y acciones de factura siguen siendo UI de negocio |
| Infraestructura/adaptadores | PrismaPg, cliente extendido, Auth.js, SimpleWebAuthn, Storage, OCR local, Excel/CSV | Dependencias concretas en el anfitrión; introducir puertos solo donde se extrae comportamiento |
| Composición anfitriona | `src/app`, `AppHeader`, `Providers`, proxy, páginas, configuración y scripts | Conserva URLs, composición responsive, identidad y traducción HTTP |

`useOrders` mezcla sesión, fetch y actualizaciones optimistas; `useOrderFilters` es presentación de encargos; `useAutoLogout` es política de sesión de la pantalla empleado. No son tres módulos vendibles. Dashboard y exportaciones son lecturas compuestas, no una dependencia central para todos los negocios.

## Acoplamientos que afectan la extracción

| Evidencia | Consecuencia |
|---|---|
| Importación directa de `prisma` en handlers y bibliotecas | Dominio ligado a conexión global, modelo generado y mayúsculas de escritura |
| `payments.ts` gestiona gastos, permisos funcionales, facturas, movimientos y cierres | Separarlo primero tendría riesgo contable elevado; conservar locks y transacciones |
| `shift-fund.ts` propaga cambios de gastos a turnos posteriores | Gastos/caja no pueden extraerse como dos CRUD independientes |
| `recipe-control.ts` actualiza producto/precio y mantiene versiones | Recetas dependen de catálogo y costes; no basta mover el editor |
| Producción/merma usa balances, turno y revisión operativa | Extraer requiere contrato de contexto y unidad transaccional, no eventos asíncronos improvisados |
| Capturas enlazan Invoice/Receipt y construyen líneas/impuestos en transacción | Conciliación documental es un puente, no acceso libre entre repositorios |
| Order→Coupon con FK única/cascade; entrega emite cupón dentro de transacción | El piloto necesita repositorio ligado al `tx`, y encargos debe poder operar sin emitir cupones |
| Encargos GET/PATCH/upcoming incluyen Coupon directamente | Desactivar cupones exige retirar también estas lecturas laterales |
| AppHeader, campana y lista de encargos conocen cupones | Desactivar exige navegación, notificaciones y badges, no solo ocultar `/cupones` |
| Factura/archivo/conformidad son tres peticiones | No intentar resolver consistencia distribuida incidentalmente durante modularización |
| Valores fiscales fijos, ubicación CAFETERIA, excepción nominal de borrado y marcas/logo | Configuración específica de Fans; impide afirmar portabilidad general de todos los módulos |

## Autenticación y autorización

Auth.js mantiene sesiones JWT y revalida User/authVersion. El proxy protege pantallas, **no APIs**; `withAuth` solo autentica. Cada handler aplica sus permisos. Roles internos ADMIN/PARTNER/EMPLOYEE/BAKERY aceptan aliases históricos. Pagos añade funciones por entidad/vigencia y segregación.

**Observado:** no existe derecho contratado de cliente, ni equivalencia legítima entre «administrador» y «cliente con todos los módulos». El nuevo control será una condición adicional, nunca sustituto del permiso existente.

## Datos y múltiples clientes

**Observado:** búsquedas en esquema, consultas y código no muestran Tenant/Organization/Membership/Subscription ni claves de organización. `Order.clientName/clientPhone` identifica al destinatario de un encargo, **no** al cliente comercial del software. OBRADOR/CAFETERIA son entidades del negocio, no tenants.

Email, código de producto/cupón, turno abierto y varias secuencias/restricciones son globales. Las consultas y URLs no tienen alcance de organización. RLS habilitada en algunas migraciones no proporciona por sí sola aislamiento entre clientes.

**Implicación:** esta entrega puede variar capacidades por **instalación de un cliente**, pero no alojar con seguridad clientes distintos en las mismas tablas. Multitenancy exigiría decisión explícita, membresías, scoping de consultas, FKs/índices, Storage, migración histórica y pruebas de aislamiento. No se implementa.

## Integraciones

Persistencia PostgreSQL/Prisma; identidad Auth.js/WebAuthn; archivos Supabase Storage; OCR Tesseract/PDF.js en navegador; CSV/Excel; WhatsApp mediante enlace/compartición manual. No hay integración bancaria de ejecución, proveedor de cobros SaaS, correo transaccional o cron Meta activo que deba abstraerse ahora.

## Contraste con documentación

La documentación base coincide en los límites principales: recepción/conteo no publica stock, pago no envía transferencia, captura no equivale a factura, sugerencias GET pueden escribir, un turno abierto global. No se detectó una nueva contradicción funcional que justifique cambiar esas reglas.

**Discrepancia de terminología:** «módulo» en el inventario de componentes/bibliotecas significa archivo, no módulo de negocio extraíble. Sus 70 componentes no son 70 productos. Los recuentos y mapas previos son la instantánea anterior; el piloto añade fuentes y sustituye algunas implementaciones por fachadas, sin invalidar las fichas de URLs.

No se consultaron datos reales ni archivos de entorno. La verificación de servicios remotos sigue pendiente.
