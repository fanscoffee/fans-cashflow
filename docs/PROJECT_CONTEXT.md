# Contexto inicial para un LLM

**Último contraste: 31-12-2026.** Leer también [LLM_GUIDE.md](LLM_GUIDE.md): decisiones, rutas de código y lista de comprobación para continuar. Describe código/evidencia acotada, no certifica producción; comprobar `git status` antes de asumir qué está confirmado o publicado.

**Migración en curso:** consultar [producto modular](modularization/README.md). Cupones utiliza API pública en `src/modules/coupons` y adaptador/composición en `src/application`; `lib/coupon-*` conserva fachadas. Solo Cupones admite desactivación comercial completa, con todo activo por defecto. Las cifras siguientes describen la base funcional, no un inventario de los nuevos archivos de infraestructura.

## Producto y alcance confirmado

Fans CashFlow es una aplicación interna de caja y gestión operativa para un negocio de cafetería y obrador. Gestiona turnos, ingresos declarados por efectivo/Caixa/Santander, fondo, gastos, encargos y cupones; además catálogo de productos/proveedores, recepciones, conteos físicos, recetas, producción/mermas, facturas operativas, capturas contables y pagos documentados.

No es una pasarela bancaria: registrar un pago crea apuntes internos, **no ordena una transferencia**. La venta teórica no viene de un TPV integrado: se calcula con conteos y recepciones; los tickets se leen por OCR local y se confirman manualmente.

Dirección de producto: mismo código configurable, instalaciones y bases independientes por cliente, sin forks por plan. El runtime actual solo configura la instalación predeterminada; no implementa multitenancy ni cobro comercial y no se ha creado una segunda instalación en estas tareas.

## Mapa financiero actual

| Pantalla | URL | Responsabilidad / datos |
|---|---|---|
| Facturas | `/admin/facturas`, `/socio/facturas` | Documentos operativos `Invoice`, líneas/albaranes y conformidad; **sin seguimiento de gastos corrientes** |
| Gastos corrientes | `/admin/gastos`, `/socio/gastos` | Seguimiento de `CurrentExpense` de turnos y extra; alta extra, edición y anulación permitidas |
| Pagos | `/admin/pagos`, `/socio/pagos` | Registrar pagos de gastos sin aprobación previa; anticipos por API con autorización/segregación. Sin nuevos pagos de facturas; historial conservado |
| Gestoría | `/gestoria` | Capturas `AccountingInvoice`, impuestos, exportación y vinculación documental |
| Turno del empleado | `/empleado` | Mantiene el registro de gastos de su turno; estos aparecen también en el seguimiento de gestores |

Gastos tiene entrada propia en **Gestión**, en móvil y escritorio. Reutiliza `CurrentExpensesTracking` y las APIs `/api/pagos/gastos`; la separación inicial fue de navegación/composición. Desde la nueva decisión del 30-12-2026 se elimina su autorización y se añade REGISTERED con migración aditiva aplicada/verificada con autorización en la base configurada, sin duplicar registros ni crear un módulo comercial. Detalle: [flujo y activación](flows/payments.md), [admin](pages/admin-expenses.md), [socio](pages/partner-expenses.md).

## Cambios recientes que condicionan el mantenimiento

- **Rectificar aportaciones al fondo (31-12-2026, código local):** botón «Corregir aportación» en Fondo para ADMIN/PARTNER, motivo obligatorio, revisión anterior/nuevo/diferencia e impacto y confirmación versionada. Conserva depósito original y ledger auditable separado; ajusta apertura/final del abierto o queda pendiente para próxima apertura/reapertura, con incorporación única por FK. **No reescribe cierres anteriores ni genera gasto/retirada física**. No se consultó/corrigió la aportación real comunicada ni se cambiaron roles. Nueva `20261231030000_add_fund_addition_corrections` **aplicada/verificada con autorización posterior**: 47 completas, 0 pendientes/fallidas, checksums correctos, tabla/RLS/permisos/checks/FKs/índices y preservación de esquema anterior comprobados en ambas conexiones, `LIMIT 0` sin filas financieras. Despliegue coordinado; no operar ledger con servidores antiguos. **1.719 pruebas en 180 archivos**, TypeScript/ESLint/Prisma/build correctos; concurrencia/ciclo simulados, no SQL concurrente real. Sin commit/push/despliegue de esta entrega. El cambio previo de personas compartidas ya se publicó en `0405f75` a `origin/juan`; las notas anteriores de «local» describen aquellas operaciones. [Flujo y activación](flows/shifts-fund.md#corregir-una-aportación).

- **Personas compartidas (31-12-2026, código local):** equipos de planificación Cafetería/Obrador independientes del rol, configurables por gestor en un único perfil; sin configuración conserva equipo habitual. Paleta «Compartida», referencias publicadas del otro equipo de solo consulta sin cobertura propia, Mi horario combina ambos con origen. Publicaciones con locks por persona comprueban solapes entre equipos; vacaciones y compensación por festivo siguen únicas. No se consultó/configuró ninguna cuenta real. Nueva migración `20261231020000_add_shared_employee_teams` **aplicada y verificada con autorización posterior**: 46 completas, 0 pendientes/fallidas, checksums correctos; columna/CHECK y preservación de esquema/RLS/permisos verificados por ambas conexiones, `LIMIT 0` sin filas laborales. No editar SQL aplicado; coordinar despliegue. **1.645 pruebas en 176 archivos**, TypeScript/ESLint/Prisma/build correctos; concurrencia simulada, no SQL concurrente real. Sin commit/push/despliegue nuevo. El código previo de Obrador sí se publicó en `16d04d9` a `origin/juan` después de su verificación inicial; las notas anteriores de «local» describen aquella operación. [Flujo y activación](flows/employee-profile.md#equipos-compartidos).

- **Equipo de Obrador completo (31-12-2026, código local):** por confirmación del usuario, BAKERY/OBRADOR tiene perfil laboral completo y calendario con la misma franja 06:30–21:30. Gestión → Equipo separa Cafetería/Obrador, plantilla por rol, calendario/festivos/revisión/publicación independientes y borradores conservados al alternar. `/obrador/perfil` permite solo consulta propia; Encargos y permisos de caja/gestión no cambian. Nóminas conservan política RRHH, privacidad y auditoría; no se activa modo restringido. Nueva migración `20261231010000_add_employee_schedule_teams` **aplicada y verificada por autorización posterior** en la base configurada: default Cafetería y único equipo/lunes, 45 migraciones completas sin pendientes/fallidas, checksums correctos, RLS/grants/constraints e índice comprobados en ambas conexiones, SELECT `LIMIT 0` sin filas laborales. **1.596 pruebas locales en 174 archivos**, TypeScript/ESLint/Prisma/build correctos. Sin datos laborales de prueba, navegador, commit/push o despliegue. [Activación y reversión coordinadas](flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada).

- **Más información al vincular en Gestoría (31-12-2026, código local):** el usuario elige mostrar datos, no completar/editar. AccountingReconciliationPanel incluye detalles de la captura: fechas, concepto, entidad original/tipo/origen, forma de pago documental, desglose IVA estándar/otros tipos, IRPF y totales persistidos. Componente sin efectos/escrituras ni consultas extra; no recalcula cuotas OCR ni modifica captura/contrato de vínculo. Conserva efectos auxiliares previos del GET al abrir. Sin esquema, migración, dependencias o datos reales. [Ficha](components/accounting-capture-details.md).

- **Validación documental desde detalle (31-12-2026, código local):** botón «Validar factura» también para vinculadas, sin editar/desvincular. ADMIN/PARTNER con AUTHORIZE, adjunto existente o subida separada con REGISTER, revisión y confirmación explícitas. GET detalle entrega permisos por entidad y versión, sin caché; conformar conserva periodo/distribución Decimal y añade CAS estado+updatedAt/409. Usuario/fecha reales y auditoría transaccionales; no cambia totales, líneas, vínculos ni pagos históricos. No valida facturas automáticamente ni reabre periodos; sin migración/variables ni datos reales. **1.506 pruebas en 170 archivos**, TypeScript/ESLint/Prisma/build correctos. [Flujo](flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).

- **Registro de pagos de facturas retirado (31-12-2026, código local):** decisión expresa posterior a gastos: conservar facturas, conformidad, adjuntos y vínculos de Gestoría, pero no registrar sus pagos. Dashboard y `/documentos` devuelven `invoices: []` sin consultar facturas; POST con INVOICE/FACTURA, incluso mezclado, da 410 `INVOICE_PAYMENTS_REMOVED` antes de acceder a DB. Formularios/OCR ya no capturan fecha/importe pagado; alta/edición rechazan valores de pago nuevos y editar no reinicia históricos. Lista sin columna Pago, detalle histórico solo consulta; P1c retirado como `null`. Historial, consulta/anulación/conciliación de pagos anteriores y métricas de cierres previos se conservan. Gastos/anticipos sin cambios. No requiere migración ni variable. Verificación: **1.467 pruebas en 170 archivos**, TypeScript/ESLint/Prisma/build correctos. [Flujo](flows/payments.md#pagos-de-facturas-retirados).

- **Gastos sin autorización (30-12-2026, `cf0f801`):** alta/edición REGISTERED, sin matriz/OTR/aprobación/rechazo ni bloqueo por autorizador histórico al pagar. Pendientes/autorizados antiguos tratados como registrados; rechazos no reactivados automáticamente. Pagos mantiene EXECUTE, importes, cuentas, periodos y locks; facturas/anticipos conservan su circuito. Enum aplicado/verificado con autorización: 43 migraciones al día y checksums correctos, cast y consulta runtime `LIMIT 0` sin leer/modificar gastos reales. No certifica despliegue. [Flujo](flows/payments.md).
- **Conciliación:** el servidor resuelve proveedor explícito, NIF, guardado o nombre exacto normalizado único, en ese orden. El nombre solo habilita revisión; confirmar sigue exigiendo identidad fiscal o motivo de excepción.
- El selector recarga albaranes al cambiar proveedor, descarta selecciones/respuestas antiguas y conserva proveedor al actualizar. Una consulta explícita por `supplierId` no guarda la elección; el GET sin ese parámetro **puede escribir** estado/proveedor. [Contrato](api/accounting.md).
- Vincular albaranes desde Gestoría crea una factura operativa nueva; no completa otra ni conforma/paga automáticamente. La discrepancia se reprodujo en local, sin consultar los registros reales del proveedor afectado.
- **Duplicados en Gestoría:** POST/PATCH avisa antes de persistir, muestra coincidencias con autor/fecha/importe y exige confirmación explícita de los IDs para continuar. Comparación por NIF y referencia normalizada, bloqueo transaccional por identidad; no es UNIQUE ni limpieza de históricos. [Flujo](flows/accounting.md#aviso-de-duplicado-antes-de-guardar).
- **Perfil laboral:** `/empleado/perfil` es consulta personal de nóminas/horarios/jornadas/festivos/vacaciones; ADMIN/PARTNER gestionan en `/admin/equipo` o `/socio/equipo`. Alta explícita, 2,5 días naturales por mes de alta con prorrateo diario y máximo 30/año. No deriva asistencia de caja. Migración aplicada el 28-12-2026; bucket privado PDF/6 MiB creado y verificado el 29-12-2026 con clave servidor ya disponible. Sin abrir/subir nóminas reales ni probar sesiones HTTP. [Flujo y puesta en marcha](flows/employee-profile.md).
- **Festivos trabajados (29-12-2026, código local):** cada jornada con `worked && holiday` genera 1 día extra en el total devengado, fuera del tope ordinario de 30. Desglose ordinarias/compensación; sin anticipar festivos futuros, duplicar al guardar ni alterar registros reales. No requiere migración.
- **Calendario semanal (29-12-2026, código local):** vista conjunta para gestores con bloques movibles, turnos partidos, cobertura exacta y publicación versionada; cada empleado solo ve sus horarios publicados. Confirmar trabajo en festivo es una acción explícita e idempotente. Migración de dos tablas aplicada/verificada con autorización; código aún sin desplegar. Se corrigieron, tras autorización expresa, seis festivos de la empleada indicada para marcar trabajo real, con seis auditorías, sin tocar otros campos ni nóminas.
- **Redimensionado directo (29-12-2026, código local):** tiradores superior/inferior y teclado ajustan duración sin formulario, en pasos de 15 minutos, con previsualización, cancelación y protección de solapes. Vista habitual 06:30–21:30; preserva registros anteriores fuera de franja. Sin cambio de API/esquema, migraciones ni operaciones reales.
- **Cuentas inactivas (29-12-2026, código local):** calendario y desplegable de Perfiles y nóminas filtran por rol y acceso no revocado (`authVersion >= 0`); PUT/POST de horarios rechazan inactivos bajo locks. Los bloques ocultos y perfiles históricos se conservan; consultas individuales por ID mantienen permiso gestor. No se modifica ninguna cuenta real.
- **Mi horario individual (29-12-2026, código local):** perfil propio o seleccionado por gestor muestra solo calendario publicado de esa persona, en consulta; formulario/tablas de jornadas solo en Días trabajados y festivos. GET semanal admite `userId` con autorización/filtrado servidor, sin permitir consultas entre empleados. Gestores pueden leer históricos individuales de bajas sin incluirlos en el cuadrante conjunto.
- **Acumulación laboral (30-12-2026, código local):** por decisión expresa, vacaciones y descanso por festivos pendientes se acumulan desde 2026 para años siguientes, sin caducidad automática; déficits conservados. Desglose de arrastre devengado y previsto para años futuros, sin saldos anteriores a 2026 ni créditos persistidos. Depende del histórico registrado. Sin migraciones ni consultas/mutaciones reales. [Fórmulas](flows/employee-profile.md#cálculo-de-vacaciones).
- **Primera fase de seguridad (`8907bb2`, 30-12-2026; despliegue no comprobado):** Auth.js y repositorio público conservados; dependencias corregidas, nueva política de alta/reset, sesiones de 8 horas con transición, comprobación de origen y auditoría de cuentas/descargas de nóminas. RRHH nominativo preparado **sin activar**; MFA y recuperación pendientes. No retirar permisos hasta confirmar responsables. GET de descarga escribe auditoría. [Plan y límites](security-hardening.md).
- **Segunda fase, solo Supabase (30-12-2026, código local):** decisión expresa de no añadir proveedores ni comprometer operativa. Redis preparado se retira, sustituido por contador atómico PostgreSQL sobre conexión Prisma existente, predeterminado **memory**. Migración aditiva de tabla aislada **sin aplicar en Supabase**, sin tocar cuentas/negocio. Vinculación del login con passkey al navegador preparada, predeterminado **off**, sin requerir nuevas credenciales ni cambiar sesiones. Inicialmente SQL simulado, después ensayo PostgreSQL local autorizado; WebAuthn sintético con biblioteca real. Falta validar configuración/capacidad remota y navegadores antes de activar.
- **Ensayo PostgreSQL local autorizado (30-12-2026):** cuota gratuita Supabase agotada; no crear otro proyecto ni pausar el obrador. Docker existente arrancado y PostgreSQL 17.12 temporal, solo 127.0.0.1/tmpfs, sin `.env` ni datos reales. **9 pruebas SQL reales aprobadas**, incluidos 32 intentos concurrentes, RLS/grants locales, expiración/limpieza/timeouts y Prisma; corregido redondeo de deadline. Contenedor/red retirados. `pnpm test:postgres:local` reproduce. No certifica Supabase remoto ni navegadores; migración allí sin aplicar y controles apagados.
- **Migración de contadores aplicada (30-12-2026, autorización expresa posterior):** preflight verifica destino compartido runtime/CLI/Storage, 43 migraciones correctas y única pendiente. Prisma 7.10 aplica solo `20261230010000_add_authentication_rate_limits`; después **44 completadas, 0 pendientes/fallidas, checksums correctos**. RLS, cero políticas/permisos cliente/públicos, tres constraints, dos índices, permisos servidor y SELECT `LIMIT 0` verificados por ambas conexiones, sin leer/modificar registros del negocio. Backend PostgreSQL/passkeys/RRHH siguen sin activar; no push ni despliegue.
- Verificación anterior de la fase de seguridad: **1.455 pruebas habituales aprobadas en 170 archivos**, más **9 pruebas SQL reales separadas** en PostgreSQL local desechable; TypeScript, ESLint, Prisma y **build de producción** correctos (30-12-2026), audit completo/producción sin avisos. Pruebas aisladas de servicios reales; aplicación/verificación remota de la migración es una operación separada autorizada, limitada a esquema e historial. No implica E2E, navegador, carga del Supabase operativo ni despliegue. [Evidencia fechada](testing.md).

## Stack y organización

Fuente: [package.json](../package.json), [mise.toml](../mise.toml), [esquema](../prisma/schema.prisma).

- Next.js **16.5.3**, App Router; React/React DOM **19.2.4**, TypeScript estricto.
- Auth.js/NextAuth **5.0.0-beta.32**, sesiones JWT, credenciales y rutas WebAuthn propias con SimpleWebAuthn 14.
- Prisma 7 con adaptador PostgreSQL `@prisma/adapter-pg`; PostgreSQL asociado a Supabase. Storage privado separado.
- Tailwind CSS 4, Recharts; React Hook Form + Zod 4.
- OCR en navegador: Tesseract.js 7 y PDF.js 6. Excel con `write-excel-file`; CSV propio.
- Vitest 4 + Testing Library + jsdom. pnpm fijado; Node fijado en `mise.toml`.

| Directorio | Responsabilidad |
|---|---|
| `src/app` | 25 páginas, 2 layouts, proveedor y cliente de encargos; 100 Route Handlers |
| `src/components` | 53 módulos TSX UI sin pruebas; algunos incluyen varios componentes |
| `src/hooks` | `useOrders`, `useOrderFilters`, `useAutoLogout` |
| `src/lib` | 57 módulos de reglas, esquemas, persistencia, OCR y compatibilidad |
| `src/types` | Contratos de turnos/encargos y ampliación de Auth.js |
| `src/core/capabilities`, `src/modules/coupons`, `src/application` | Resolver comercial, dominio/puertos públicos de Cupones y composición/adaptador de la instalación |
| `src/utils/supabase` | Factories SSR/browser sin uso observado en el circuito principal |
| `prisma` | 66 modelos, 29 enums, 47 migraciones SQL y seed; las 47 aplicadas/verificadas con autorización en la base configurada, incluida nueva tabla de rectificaciones. Otras instalaciones requieren su propia activación; no editar migraciones ya aplicadas |
| `scripts` | Informes, preparación legacy, demo y reparaciones puntuales |
| `public` | Logos y workers/modelos OCR locales; no inventariar librerías minificadas como componentes |

## Puntos de entrada

- [RootLayout](../src/app/layout.tsx) → [Providers](../src/app/providers.tsx): `SessionProvider` y captura global de inputs.
- [proxy.ts](../src/proxy.ts): redirecciones de pantallas. **No cubre `/api`**.
- [auth.ts](../src/lib/auth.ts), [withAuth](../src/lib/with-auth.ts), [roles.ts](../src/lib/roles.ts): identidad y autorización.
- [prisma.ts](../src/lib/prisma.ts): cliente compartido, adaptador y extensión de mayúsculas.
- [payments.ts](../src/lib/payments.ts): autorización funcional, segregación, pagos/gastos y periodos.
- [recipe-control.ts](../src/lib/recipe-control.ts), [production-control.ts](../src/lib/production-control.ts), [inventory-ledger.ts](../src/lib/inventory-ledger.ts).
- [accounting-reconciliation.ts](../src/lib/accounting-reconciliation.ts): construir factura desde captura/albaranes; las transacciones viven en sus [rutas API](api/README.md).

## Conceptos que no se deben confundir

1. **`Invoice` ≠ `AccountingInvoice`**: factura operativa frente a captura independiente de gestoría. Relación opcional 1:1, confirmada por humanos; el registro de pagos de facturas se ha retirado.
2. **`Expense` ≠ `CurrentExpense`**: gasto histórico simple frente a registro actual auditable, sin autorización previa; tampoco equivale a un pago.
3. **Fondo de turno ≠ `FundsAccount`**: el primero se hereda entre turnos; las segundas tienen un libro de movimientos para pagos. `CashTracking` solo clasifica efectivo.
4. **Conteo físico ≠ libro de existencias**: guardar una recepción o un conteo no publica movimientos en `InventoryBalance`. Producción/mermas usan el libro; comparación mensual usa conteos/recepciones.
5. **Rol ≠ entidad ≠ función de pago**: `BAKERY` puede ser rol (interfaz de encargos), entidad (Obrador) o valor de enum según el campo.
6. **`status`, `workflowStatus`, `paymentStatus`** de factura son ejes distintos. Un `status: "CONFIRMADA"` no significa conformidad para pagos.

## Invariantes y precauciones

- Leer [AGENTS.md](../AGENTS.md) y las guías **instaladas** de Next antes de cambiar convenciones. Aquí existe `src/proxy.ts`, no un middleware Next activo. `params` en handlers es una promesa.
- `withAuth` comprueba sesión con `user.id` y origen de escrituras; cada endpoint debe mantener sus controles de rol/función/propiedad. Ocultar un botón no autoriza la operación.
- Enums de Prisma en inglés, valores SQL históricos en español mediante `@map`. [database-enums.ts](../src/lib/database-enums.ts) acepta aliases en entradas concretas. No traducir indiscriminadamente strings ni retirar compatibilidad sin revisar consumidores.
- La extensión Prisma convierte texto persistido a mayúsculas recursivamente salvo excepciones; el proveedor hace algo parecido con inputs. `data-preserve-input` solo evita la transformación de interfaz.
- No sustituir `Decimal` por sumas flotantes en pagos. Preservar bloqueos transaccionales y restricciones SQL no representadas en Prisma.
- Un solo turno abierto globalmente; fecha/franja única; reapertura solo `PARTNER` y último turno por **creación**.
- Fondo final = apertura − gastos legacy − gastos corrientes no anulados. Cambiar un gasto histórico puede propagar diferencias a turnos posteriores.
- Gastos corrientes no requieren aprobación; se conservan permisos de registro/ejecución y límites financieros. Anticipos mantienen autorización/segregación. Facturas conservan conformidad documental, sin nuevos pagos; no eliminar/reiniciar sus históricos financieros ni impedir su consulta/reversión autorizada.
- Recetas con producción histórica conservan sus versiones/costes. No reescribir consumos antiguos ni borrar movimientos: se reversan.
- OCR propone datos, no demuestra exactitud fiscal. Factura operativa, adjunto y conformidad son **tres peticiones**, con éxito parcial posible.
- No ejecutar seeds, migraciones, reparaciones ni handlers —ni siquiera asumir que todo GET es de solo lectura— sobre un entorno real durante una investigación.
- No copiar `.env`, fixtures con datos de identificación ni seeds de cuentas a documentación.
- No confundir perfil laboral con caja: fecha de alta distinta de creación de cuenta; nóminas privadas, sin cálculo salarial/pagos; previsión de vacaciones distinta de devengo adquirido. Empleado sin escritura y sin solicitudes; ver [activación](flows/employee-profile.md#activación-segura).
- Obrador tiene los mismos datos laborales que Cafetería, no sus permisos de caja. Pertenencias de planificación independientes del rol; si no configuradas conservan el equipo habitual. No cambiar roles ni mover históricos implícitamente. Nueva migración de pertenencias y despliegue coordinados; no mantener publicadores antiguos al activar compartidas ni volver a código de lunes único tras publicar Obrador.

## Continuar

[Arquitectura](architecture.md) · [Reglas](business-rules.md) · [Datos](data-model.md) · [Pantallas](pages/README.md) · [Componentes](components/README.md) · [Flujos](flows/README.md) · [Pruebas y límites](testing.md) · [Incidencias verificadas](maintenance.md).
