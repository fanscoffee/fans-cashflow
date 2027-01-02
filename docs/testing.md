# Pruebas y verificación

Resultados fechados, no garantías sobre cambios posteriores. El [piloto modular de Cupones](modularization/verification.md) tiene además verificación de contratos, capacidades y extracción.

## Dashboard mensual con gastos de Gestoría

**02-01-2027: 1.732 pruebas en 181 archivos**, 0 fallos/pendientes; TypeScript, ESLint y build Next 16.5.3 correctos. **34 focalizadas/2 archivos**, incluidas 18 API repetidas en TZ America/Los_Angeles. Contrato primero falla en 7 casos con implementación anterior (18 casos API iniciales). Informes privados `dashboard-accounting-{red,targeted,timezone,vitest}.json`.

- [API](../src/app/api/dashboard/__tests__/route.test.ts): todas las capturas por fecha documental, vinculadas/no vinculadas, sin exigir conformidad; ninguna consulta de Invoice/Payment; totales igual que Gestoría con todos los IVAs/retenciones aunque invoiceTotal guardado sea obsoleto. Gastos extra y de turno una sola vez por devengo; caja histórica/CSV coherentes, resumen diario/orígenes/exportaciones suman igual, calendarios UTC completos de febrero bisiesto y cambio de año. 401/403/400 y fallo de una fuente sin resumen parcial.
- [UI](../src/components/__tests__/dashboard.test.tsx): desglose mensual e importes textuales, series diarias apiladas sin sumar expenses otra vez, nueva etiqueta/explicación, exportación Gastos y compatibilidad legacy. Cambio de mes fallido no muestra/exporta datos anteriores; se recupera con filtros y una respuesta lenta no reemplaza el mes seleccionado.

```sh
env DATABASE_URL=postgresql://localhost:1/dashboard_tests_disabled DIRECT_URL=postgresql://localhost:1/dashboard_tests_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

Sin consultas/escrituras Supabase, SQL, datos reales, cambios de esquema/migraciones/permisos/dependencias ni commit/push/despliegue nuevos. Recharts sustituido por componentes de prueba para validar wiring/datos, no prueba visual/E2E. No cambia el XLSX contable ni sus filtros; no demuestra igualdad de ese archivo con el resumen. [Criterio confirmado y límites](flows/exports.md#dashboard-operativo).

## Retirada del módulo operativo de Pagos

**01-01-2027: 1.715 pruebas en 181 archivos**, 0 fallos/pendientes; TypeScript, ESLint y build Next 16.5.3 correctos, con DB local inoperante/Storage vacío. Contrato primero falla en **24 casos/5 archivos**; después 119 focalizadas/7 archivos pasan y suite habitual completa correcta. La reducción respecto a 1.732 se debe al panel/escritor eliminados y sus pruebas obsoletas, sustituidas por contratos de retirada (sin skips).

Cobertura: [cabecera](../src/components/__tests__/app-header.test.tsx) sin Pagos en escritorio/móvil/custom links, Gastos conservado; [páginas](../src/app/(dashboard)/__tests__/module-pages.test.tsx) redirección servidor sin fetch y carga de Gastos; [catálogo](../src/application/__tests__/customer-capabilities.test.ts) sin payments/access; [servicio](../src/lib/__tests__/payments-module-retirement.test.ts) 410 para aliases/destinos/mezclas/exceso sin tocar Prisma; [HTTP](../src/app/api/pagos/__tests__/workflow-routes.test.ts) 410 sin leer cuerpo, 401/403 conservados y documentos pagables vacíos. [Histórico/anulación](../src/app/api/pagos/[id]/__tests__/route.test.ts), [gastos/fondo](../src/lib/__tests__/payments.test.ts) y pruebas de formularios/turnos siguen pasando, sin nuevos Payment/ledger al registrar gastos.

Informes privados `payments-module-removal-{red,targeted,vitest}.json`. Sin SQL nuevo ni repetición de suite PostgreSQL (no cambian esquema/migraciones), sin consultas/escrituras remotas/seeds. No prueba navegador, E2E ni despliegue. Cambios locales, publicación pendiente. [Decisión operativa](flows/payments.md#retirada-del-módulo-operativo-de-pagos).

## Retirada aplicada — fallo reproducido y reparación auditada

**01-01-2027: 33 SQL reales en 3 archivos y 1.732 habituales en 181 archivos**, sin fallos/pendientes; TypeScript y ESLint correctos. Build anterior del mismo código de aplicación correcto; esta continuación solo cambia prueba/documentación, no repite build. Informes privados `postgres-security-QFKxaF/vitest.json` y `payment-approval-completed-vitest.json`.

El paquete SQL ahora tiene **6 pruebas**: añade reproducción del intento 48 fallido sin marca, comprueba rollback de esquema/detalle y 0 pasos, usa Prisma para marcarlo revertido, ejecuta el **mismo SQL** con habilitación en la misma sesión y registra 48 aplicada mediante Prisma. Comprueba checksum, conservación del intento revertido y detalle completo, además de recuperación compensatoria 49 local y rechazo ante filas. Las 18 pruebas de retirada y 9 de seguridad anteriores siguen pasando. Solo PostgreSQL desechable local/datos sintéticos; contenedor/red/tmpfs retirados.

**Aplicación remota separada autorizada, verificada 14:44:40 UTC:** tabla ausente, **48 completas/0 pendientes/sin resolver**, intento fallido conservado como revertido y 47 originales intactas. Dos conexiones TLS coinciden; catálogo de otras tablas/RLS/ACL/constraints/índices/enums preservado, SELECT LIMIT 0 en 11 relaciones y status Prisma correctos. 401 HTTP real sin sesión en detalle, sin ID real; no sesión autorizada/detalle real/navegador ni comparación fila a fila. Backup real privado persistente disponible; artefactos jamás en Git.

Mac nativo P1011/TLS sin DDL, resuelto usando CLI Linux local con validación estricta. Pooler no transmite marca de arranque; corrección ensayada/aplicada usa SET en la misma sesión y conserva íntegra la puerta de aprobación. Logs e historial conservan la incidencia; no se alteran SQL/checksums para hacerla pasar. [Evidencia y límites](audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada).

## Retirada definitiva versionada — cliente actual sin modelo

**01-01-2027: 1.732 habituales en 181 archivos y 32 SQL en 3 archivos**, todas correctas; generación Prisma, TypeScript, ESLint y **build Next 16.5.3 correctos** con esquema principal de 65 modelos. Suite habitual/build con DB local inoperante, Storage vacío y controles de prueba; build carga configuración normal de Next con destinos reales anulados por variables de entorno. Sin SQL remoto aplicado.

El ensayo SQL reconstruye el contrato anterior con [fixture exclusivamente de pruebas](../tests/postgres/fixtures/payment-approval-schema.mjs), verifica su reducción exacta al esquema actual, reproduce las 47 migraciones originales e incorpora **el archivo real versionado** como 48. Recupera mediante migración compensatoria 49 solo en copia local. Cliente actual sin PaymentApproval lee detalle completo antes/después; conteos/inserciones legacy de prueba usan SQL explícito en la base desechable. Se mantienen casos de filas/dependencias/locks/RLS/rollback y recuperación tras COMMIT. Contenedor/red/tmpfs retirados.

Informes privados `payment-approval-active-vitest.json` y `postgres-security-QBqB0f/vitest.json`. Copia **real** renovada de tabla vacía restaurada localmente y guardada también en almacenamiento privado persistente fuera de Git; no es backup remoto. El resultado no certifica alias efectivo/SHA/procesos antiguos en Vercel ni detalle con sesión real; bloqueo operativo impide aplicar la migración autorizada condicionalmente. **Migrate deploy ya intentaría la 48 y falla sin habilitación**, no usarlo como prueba inocua. [Estado y límites](audits/table-retirement-rollout-2027-01-01.md#retirada-definitiva-autorizada-y-bloqueo-de-aplicación).

## Copia real y cliente candidato — verificación adicional

Antes de la publicación autorizada del paquete inactivo se repiten **1.732 habituales/181 archivos y 32 SQL/3 archivos**, sin fallos/pendientes; TypeScript/ESLint correctos. Informes privados `payment-approval-publication-vitest.json` y `postgres-security-jze6GE/vitest.json`. Contenedor sintético retirado, sin escrituras Supabase ni build nuevo. Esto actualiza la nota de «no se repiten» del momento anterior descrito a continuación.

**01-01-2027:** preflight autorizado de solo lectura confirma 0 PaymentApproval y 47 migraciones correctas. Dump real **schema-only de una tabla vacía**, sin registros de negocio, con propietario/grants y TLS verificado; restauración con psql y SQL compensatorio correctos en PostgreSQL 17.12 local sin red/puertos tras las 47 migraciones. Igualdad de catálogo/owner/RLS/grants/FKs/índices. Contenedor tmpfs retirado; no restauración remota ni migración real aplicada.

En copia privada de aplicación/fixtures sin `.env`, `prisma generate` genera cliente de 65 modelos y **`tsc --noEmit --incremental false` pasa**, sin modificar el esquema/cliente principales. Primer intento omitió fixtures de Cupones; se corrigió la copia, no la aplicación. No se repiten build ni 1.732 pruebas habituales/32 SQL; el arnés SQL legacy fuera de `src` no forma parte del typecheck candidato. No acredita sesiones/operativa productiva o drenaje. Copia real solo privada/temporal; no subir a Git. [Evidencia y artefactos](audits/table-retirement-rollout-2027-01-01.md#preflight-renovado-copia-real-y-cliente-candidato).

## Paquete de migración y recuperación — esquema completo local

**01-01-2027: 1.732 habituales en 181 archivos y 32 SQL reales en 3 archivos**, 0 fallos/pendientes; TypeScript y ESLint correctos. SQL: 18 casos de retirada, 5 nuevos del paquete completo y 9 de seguridad anteriores. Comandos de reproducción iguales a la sección siguiente; runner Docker existente ampliado para transmitir únicamente identidad/endpoint de su contenedor local al ensayo.

[`payment-approval-migration-package.test.ts`](../tests/postgres/payment-approval-migration-package.test.ts) crea una base auxiliar aleatoria en el contenedor desechable, exige destino 127.0.0.1/nombre reservado/daemon Unix y reproduce **las 47 migraciones reales con Prisma**, no con copia simplificada del esquema. Configuración temporal privada sin `.env`, checksums comprobados, datos financieros sintéticos. Solo crea/retira su base/roles de prueba propios; red/contenedor/tmpfs retirados al finalizar.

Prueba esquema candidato generado en memoria (65 modelos), diff limitado a retirada de PaymentApproval/FKs y copia pg_dump schema-only con huella. Demuestra lectura de detalle completo con todas las relaciones reales tras retirar la tabla; restauración psql con owner/RLS/grants/columnas/defaults/índices/FKs y datos relacionados intactos. En una copia privada de migraciones aplica la retirada como 48 y la compensatoria como 49 con Prisma, sin reescribir historial. Restaurar sobre tabla existente y retirar con filas fallan preservando evidencia.

Primer ensayo de compensatoria reveló P1014 por search_path de sesión vacío heredado del dump: generador corregido a SET/set_config locales y límites explícitos; repetición completa correcta. La recuperación tras COMMIT ahora está ensayada localmente, distinta del rollback de un fallo anterior dentro de la transacción.

Informes privados `payment-approval-package-vitest.json`, `postgres-security-VjxS2U/vitest.json` y `payment-approval-package-Iwlc9u/` (config/copia/schema candidato/diff/checksums/logs/resultados). Esquema/cliente principal sin modificar, 66 modelos y 47 migraciones activas; no build nuevo ni cliente candidato compilado/desplegado. Sin nuevas consultas/escrituras Supabase, migración promovida/aplicada, semillas reales, commit/push o despliegue. **Preview exitoso no acredita producción**; antes de ejecutar se necesitan producción verificada, copia/preflight frescos y autorización separada. [Paquete y límites](audits/table-retirement-rollout-2027-01-01.md#paquete-completo-y-recuperación-preparados).

## Borrador inactivo de retirada — ensayo PostgreSQL

**01-01-2027, base `d850dc5`: 1.728 pruebas habituales en 181 archivos** y **27 pruebas SQL reales separadas en 2 archivos** —18 de retirada + 9 de seguridad anteriores—, sin fallos/pendientes; TypeScript y ESLint correctos. No se repite build: no cambia aplicación, esquema principal o cliente. `prisma/planned-retirements/payment-approval/retire.sql` queda fuera de las 47 migraciones activas y se conserva el modelo.

```sh
pnpm test:postgres:local
env DATABASE_URL=postgresql://localhost:1/table_retirement_disabled DIRECT_URL=postgresql://localhost:1/table_retirement_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

Docker local existente, PostgreSQL 17.12 con datos sintéticos en tmpfs y puerto solo 127.0.0.1; no `.env` en la suite SQL. Suite habitual ejecutada tras retirar el contenedor. Pruebas nuevas: [`tests/postgres/payment-approval-retirement.test.ts`](../tests/postgres/payment-approval-retirement.test.ts), fixture mínima de columnas/relaciones necesarias, no toda la base. Validan retirada solo si vacía/habilitada, conservación de datos relacionados por Prisma real, aborto por filas/dependencias/cambios de contrato/RLS/locks, aislamiento explícito y rollback con fallo inyectado tras DROP. No se confunde cero visible por RLS con cero total.

Cuatro comprobaciones estáticas en [`payment-approval-retirement.test.ts`](../src/lib/__tests__/payment-approval-retirement.test.ts) protegen ubicación inactiva, modelo conservado y orden de bloqueo/vaciedad/RESTRICT; no ejecutan SQL. La regresión de aislamiento instrumenta el SQL para comprobar READ COMMITTED aun con default REPEATABLE READ; primer fallo de reemplazo de `$$` en esa instrumentación corregido, suite final correcta.

Informes privados `payment-approval-rehearsal-vitest.json` y `postgres-security-7dKOXc/vitest.json`. Contenedor/red/datos retirados. Sin nueva consulta/escritura remota, migraciones promovidas/aplicadas, permisos/variables, seeds, commit/push o despliegue. **Pendientes:** A2/verificación de versión activa, recuperación tras COMMIT y ensayo del esquema completo sin modelo; rollback dentro de transacción no demuestra esa recuperación. [Estado y límites](audits/table-retirement-rollout-2027-01-01.md#ensayo-local-del-borrador-inactivo).

## Retirada gradual — PaymentApproval A1

**01-01-2027, implementación local:** **1.724 pruebas en 180 archivos, 0 fallos/pendientes**, TypeScript, ESLint y build de producción correctos. GET detalle ya no incluye PaymentApproval y conserva `approvals: []`; tabla/modelo/relaciones siguen presentes y no hay migración nueva.

```sh
env DATABASE_URL=postgresql://localhost:1/table_retirement_disabled DIRECT_URL=postgresql://localhost:1/table_retirement_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/table_retirement_disabled DIRECT_URL=postgresql://localhost:1/table_retirement_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
```

Contrato de detalle ampliado: ORDERED/VOID/CLOSED y respuesta JSON completa con datos históricos, consulta exacta sin approvals, sin escrituras, 401/403/404 y error de lectura 500 sin fallback engañoso. El mock rechaza el include antiguo: cuatro fallos esperados antes del cambio y éxito después. No prueba ausencia de tabla en SQL, HTTP real o despliegue. Cinco casos nuevos respecto a la suite anterior; además se retiraron mocks de creación obsoletos.

La primera suite completa detectó test del dashboard con año fijo 2024, ya ausente al entrar en 2027; solo ese test se adapta al año anterior al actual. Componente y opciones del producto no cambian. Suite final completa correcta, informes privados `payment-approval-compat-red.json` y `payment-approval-compat-vitest.json`.

Sin datos reales, nuevas consultas Supabase, ensayos SQL, migración, permisos/variables, seeds, commit/push o despliegue. **Revalidar vaciedad/consumidores antes de publicar**, no inferirlos de `approvals: []` ni del COUNT del día anterior. [Plan de fases y límites](audits/table-retirement-rollout-2027-01-01.md).

## Auditoría de tablas y preparación como producto

**Seguimiento posterior de candidatas:** 79 pruebas aprobadas en 6 archivos, 0 fallos/pendientes; servicio de pagos, detalle/anulación, rutas administrativas/flujo y lista/edición de gastos. Se ejecutaron con los mismos destinos locales inoperantes y configuración aislada del comando siguiente, seleccionando `src/lib/__tests__/payments.test.ts`, `src/app/api/pagos/[id]/__tests__/route.test.ts`, `src/app/api/pagos/__tests__/{admin-routes,workflow-routes}.test.ts`, `src/app/api/pagos/gastos/__tests__/route.test.ts` y `src/app/api/pagos/gastos/[id]/__tests__/route.test.ts`. Informe privado `priority-table-review-vitest.json`. No se repiten build/TypeScript/lint al no cambiar código.

En esa revisión sí se autorizaron agregados exactos remotos: tres candidatas vacías, cero vínculos de gastos a contratos y auditorías acotadas sin coincidencias, por ambas conexiones READ ONLY/TLS. Catálogo de dependencias e historial Git contrastados; no datos individuales devueltos ni código/DDL cambiado. Son pruebas del comportamiento vigente, no de la retirada propuesta o de concurrencia SQL. [Revisión y límites](audits/priority-table-retirement-2026-12-31.md). La evidencia de la auditoría inicial siguiente no incluye esos COUNT posteriores.

**31-12-2026, base de código `4bb15ca`:** cambios exclusivamente documentales. Suite completa aislada repetida: **1.719 pruebas en 180 archivos, 0 fallos/pendientes**; TypeScript y ESLint correctos. Incluye contratos/fronteras del piloto de Cupones. No se repite build ni se genera/migra Prisma para revisar documentación.

```sh
env DATABASE_URL=postgresql://localhost:1/table_audit_disabled DIRECT_URL=postgresql://localhost:1/table_audit_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

Separadamente, auditoría remota de solo catálogo con TLS verificado por ambas conexiones, transacciones REPEATABLE READ READ ONLY y timeouts: 47 migraciones correctas, 66 tablas/752 columnas escalares sin nombres faltantes/adicionales, 129 FKs validadas y 219 índices públicos válidos/listos. Inventario incluye infraestructura gestionada y grants/RLS. No se leyeron filas del negocio ni se probaron endpoints públicos. No certifica uso real de las 66 funciones ni exposición HTTP/ausencia de filtraciones.

AST TypeScript sobre 459 archivos propios, SQL/relaciones y revisión manual de casos especiales; alcanzabilidad por archivo desde 128 entradas Next/proxy, no por ejecución de funciones. Inventario Markdown validado contra esquema: 66 modelos únicos, sin omisiones, clasificación A=61/L=2/G=1/O=1/P=1. Estadísticas PostgreSQL agregadas no se tratan como prueba de tabla vacía o uso atribuible al runtime.

Informes privados en temporal OpenCode: `table-audit-vitest.json`, `table-catalog-remote.json`, `table-access-private.json`, `table-usage-static.json` y `table-usage-classified.json`; scripts auxiliares fuera de Git. Sin modificación de código funcional, datos, esquema, políticas/grants, variables, seeds, commit/push o despliegue. [Conclusiones y límites](audits/database-and-product-2026-12-31.md).

## Rectificaciones de aportaciones al fondo

**31-12-2026, verificación local:** **1.719 pruebas aprobadas en 180 archivos, 0 fallos/pendientes**; TypeScript, ESLint, Prisma y build correctos. Suite completa después de generar Prisma durante build, con DB local inoperante y Storage vacío:

```sh
env DATABASE_URL=postgresql://localhost:1/fund_corrections_disabled DIRECT_URL=postgresql://localhost:1/fund_corrections_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/fund_corrections_disabled DIRECT_URL=postgresql://localhost:1/fund_corrections_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/fund_corrections_disabled DIRECT_URL=postgresql://localhost:1/fund_corrections_disabled pnpm exec prisma validate
```

- [Servicio](../src/lib/__tests__/fund-correction-service.test.ts): importe/precisión/límites, motivo, roles/aliases, preview sin escritura, delta Decimal, original inalterado, historial/revisión posterior, replay/versiones/impacto, déficit, auditoría fallida. Publicaciones concurrentes de correcciones serializadas por lock simulado; ciclo de pendientes, apertura/cierre/reapertura en memoria, sin duplicar aportaciones.
- [API individual](../src/app/api/fund-additions/[additionId]/__tests__/route.test.ts): 401/403, GET privado sin escritura, PATCH con actor de sesión, entradas inválidas/cuerpos excesivos, conflicto y 503 sin revelar detalles de conexión. [Lista](../src/app/api/fund-additions/__tests__/route.test.ts): efectivo/original/historial, sin sobrescribir depósito.
- [Fondo](../src/app/api/fund/__tests__/route.test.ts), [apertura](../src/app/api/shifts/__tests__/route.test.ts) y [reapertura](../src/app/api/shifts/[shiftId]/__tests__/route.test.ts): sumar pendientes solo cuando no incorporados, vincular al turno dentro de transacción y no alterar ticket/ventas/gastos.
- [Panel](../src/components/__tests__/fund-correction-panel.test.tsx) y [página real](../src/app/(dashboard)/socio/fondo/__tests__/page.test.tsx): motivo/revisión/confirmación separadas, no escritura al cancelar/editar, versión e impacto enviados, conflicto conserva campos y exige revisión nueva, historial original/correcciones, error de carga frente a vacío y éxito de guardado distinto de fallo de refresco.
- [Migración estática](../src/lib/__tests__/fund-correction-migration.test.ts): solo nueva tabla, sin DML/cambios sobre depósitos/turnos/cuentas, checks monetarios/revisión/motivo, unicidad/índices/FKs restrictivas, transacción/timeouts y RLS sin políticas/grants públicos. **No ejecuta SQL.**

Informe privado `fund-corrections-vitest.json` en temporal OpenCode. Prisma/Auth simulados; durante la implementación inicial no se consultaron/corrigieron usuarios/aportaciones reales, SQL local/remoto/concurrente, navegador/E2E, migración/seed aplicado, variables, commit/push ni despliegue. La migración estaba preparada sin aplicar; la operación autorizada posterior se detalla a continuación. Requiere despliegue coordinado; SQL aplicado no se edita. El ensayo SQL del contador de otra entrega no verifica este ledger. [Activación y límites](flows/shifts-fund.md#activación-de-rectificaciones).

**Aplicación y verificación real autorizadas (31-12-2026):** el usuario autoriza expresamente migración sin corregir aportaciones ni cuentas. Preflight por ambas conexiones con TLS verificado confirma mismo destino/base que Storage, 46 migraciones correctas y única pendiente la de rectificaciones, tabla ausente. Prisma 7.10.0 aplica solo `20261231030000_add_fund_addition_corrections`. Postflight runtime/CLI: **47 completas, 0 pendientes/fallidas y checksums correctos**. Diez columnas, Decimal(10,2), tres checks/tres FKs restrictivas validados, cuatro índices válidos/listos y unicidad depósito/revisión; RLS sin políticas/grants cliente/públicos y permisos servidor correctos.

Comparación de catálogo antes/después confirma preservación de FundAddition/Shift/ShiftClose/AuditEvent/User/CurrentExpense, incluidos campos/constraints/índices/acceso. SELECT nuevas columnas `LIMIT 0` correcto, sin leer filas financieras ni crear ajustes/cuentas/turnos de prueba. Solo DDL e historial Prisma. Informes privados `fund-correction-migration-{preflight,postflight}.json` y log CLI en temporal OpenCode. Sin variables/roles/contraseñas modificados, seeds, commit/push/despliegue; no equivale a probar escrituras concurrentes SQL, navegador o correcciones reales.

Tras regenerar cliente después de aplicar: **1.719 pruebas en 180 archivos, 0 fallos/pendientes**, con DB local inoperante/Storage vacío, y TypeScript correcto. Informe privado `fund-corrections-post-migration-vitest.json`. Mismo código funcional que el build/lint/Prisma validados anteriormente.

## Personas compartidas entre equipos

**31-12-2026, verificación local:** **1.645 pruebas aprobadas en 176 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build correctos. Suite completa después del build y de generar cliente Prisma, sin servicios reales:

```sh
env DATABASE_URL=postgresql://localhost:1/shared_employee_disabled DIRECT_URL=postgresql://localhost:1/shared_employee_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/shared_employee_disabled DIRECT_URL=postgresql://localhost:1/shared_employee_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/shared_employee_disabled DIRECT_URL=postgresql://localhost:1/shared_employee_disabled pnpm exec prisma validate
```

- [Pertenencias y filtros](../src/lib/__tests__/employee-team.test.ts): equipos explícitos, fallback por rol/aliases, rechazo de duplicados/vacíos/no laborales y filtros Prisma por pertenencia/actividad.
- [Perfil persistido](../src/lib/__tests__/employee-profile-service.test.ts): perfil único, versión, alta previa, auditoría sin modificar rol, retirada de equipo con turnos publicados desde hoy y persistencia sin duplicar documentos/vacaciones.
- [Calendario servidor](../src/lib/__tests__/employee-schedule-service.test.ts): combinación personal con propiedad SQL, equipo/festivo/revisión de origen, históricos tras retirar pertenencia, referencias limitadas al roster activo, solapes cruzados rechazados antes de escribir, turnos adyacentes válidos, vacaciones/festivo únicos.
- [Concurrencia simulada](../src/lib/__tests__/shared-employee-publication-concurrency.test.ts): dos equipos publican a la vez turnos incompatibles de una persona; los locks compartidos serializan, una publicación gana y la otra da 409. **No ejecuta PostgreSQL ni prueba su comportamiento real.**
- [UI](../src/components/employees/__tests__/employee-teams.test.tsx) y [perfil](../src/components/employees/__tests__/employee-area.test.tsx): selección de equipos solo gestora, error conserva selección, referencias no editables ni publicables, cobertura/horas separadas, horario personal combinado sin controles gestores, aviso sin perder borrador, festivos editados no usan flags publicados obsoletos.
- [Migración estática](../src/lib/__tests__/shared-employee-migration.test.ts): solo columna privada con default de compatibilidad, checks/timeouts/transacción, sin DML ni grants nuevos. No ejecuta la migración.
- APIs conservan denegación de todas las mutaciones del trabajador, propiedad, privacidad y RRHH; Prisma/Storage simulados.

Informe privado `shared-employee-vitest.json` en temporal OpenCode. Durante la implementación inicial no se consultaron/configuraron cuentas reales, ni PostgreSQL local/remoto, navegador/E2E, migración/seed aplicado, variables, commit/push o despliegue. La migración estaba preparada sin aplicar; la operación autorizada posterior se detalla a continuación. [Activación y coordinación](flows/employee-profile.md#pertenencia-múltiple-31-12-2026-aplicada).

**Aplicación y verificación real autorizadas (31-12-2026):** preflight de conexiones runtime/CLI con TLS verificado confirma mismo destino/base que Storage, 45 migraciones completas con checksums correctos y única pendiente la de pertenencias, columna y CHECK ausentes. Prisma 7.10.0 aplica solo `20261231020000_add_shared_employee_teams`, sin editar SQL. Postflight por ambas conexiones: **46 completas, 0 pendientes/fallidas, checksums correctos**, array enum no nulo/default vacío y CHECK validado. Catálogo antes/después confirma columnas anteriores, constraints/FKs e índices sin cambios, seis tablas con RLS sin políticas/permisos cliente/públicos y permisos servidor correctos.

SELECT de nuevas columnas `LIMIT 0` correcto; no se leen filas laborales ni se crean/configuran cuentas, perfiles, semanas o documentos de prueba. Solo DDL e historial de Prisma, cliente regenerado. Informes privados `shared-employee-migration-{preflight,postflight}.json` y log CLI en temporal OpenCode. La operación remota no equivale a prueba de publicación/consulta HTTP, SQL concurrente, navegador o despliegue. Sin variables/roles/RRHH/MFA/bucket alterados ni commit/push.

Suite repetida después de regenerar cliente: **1.645 pruebas en 176 archivos, 0 fallos/pendientes**, DB local inoperante/Storage vacío y TypeScript correcto. Informe privado `shared-employee-post-migration-vitest.json`; sin cambios funcionales nuevos ni repetir build/lint, que fueron correctos en la implementación anterior.

## Obrador: perfil completo y calendarios independientes

**31-12-2026, verificación local:** **1.596 pruebas aprobadas en 174 archivos, 0 fallos/pendientes**, incluidas 78 regresiones netas nuevas respecto a la entrega anterior. TypeScript, ESLint, validación Prisma y build correctos. DB local inoperante y Storage vacío; suite completa posterior al build:

```sh
env DATABASE_URL=postgresql://localhost:1/employee_teams_disabled DIRECT_URL=postgresql://localhost:1/employee_teams_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/employee_teams_disabled DIRECT_URL=postgresql://localhost:1/employee_teams_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/employee_teams_disabled DIRECT_URL=postgresql://localhost:1/employee_teams_disabled pnpm exec prisma validate
```

- [Equipos](../src/lib/__tests__/employee-team.test.ts), [permisos/perfil](../src/lib/__tests__/employee-profile.test.ts), [servicio](../src/lib/__tests__/employee-profile-service.test.ts) y [RRHH](../src/lib/__tests__/payroll-access.test.ts): roles/aliases y rechazo de no laborales, perfil completo de Obrador, consulta propia, alta/jornadas/vacaciones y auditoría, sin convertir un trabajador allowlisted en gestor de nóminas.
- [Calendario servidor](../src/lib/__tests__/employee-schedule-service.test.ts): filtros por equipo/identidad/actividad en las consultas de personas/bloques/ausencias, rol persistido de perfil seleccionado, rechazo de equipo incompatible o compañero, claves de semana/lock independientes, revisión/festivos independientes el mismo lunes, sustitución solo de la semana elegida, históricos inactivos conservados y festivo idempotente.
- [APIs de perfil/nóminas](../src/app/api/empleados/__tests__/routes.test.ts) y [horarios](../src/app/api/empleados/horarios/__tests__/route.test.ts): directorios separados, propio/ajeno, prohibición de todas las escrituras de Obrador, subida privada para un perfil BAKERY autorizado por RRHH, selectores inválidos y 503 ante columna ausente. Prisma/Storage simulados.
- [Composición real de equipos](../src/components/employees/__tests__/employee-teams.test.tsx): edición de ambos calendarios y conservación de borradores al alternar, publicación solo del equipo y revisión elegidos, selector individual sin mezclar plantillas y confirmación de festivo con equipo explícito.
- [Perfil/página](../src/components/employees/__tests__/employee-area.test.tsx), [navegación](../src/components/__tests__/app-header.test.tsx) y [proxy](../src/test/proxy.test.ts): nueva ruta propia, menú móvil/escritorio, lectura de los cuatro apartados sin directorio, sin gestión/caja ni acceso anónimo.
- [Contrato estático de migración](../src/lib/__tests__/employee-schedule-team-migration.test.ts): default Cafetería, índice equipo/lunes antes de retirar índice anterior, transacción/timeouts y ausencia de modificaciones de filas laborales o debilitamiento de RLS/grants. No ejecuta SQL ni demuestra rollback/concurrencia de PostgreSQL.

Informe privado `employee-teams-vitest.json` en temporal OpenCode. Durante la implementación inicial, diff Prisma entre datamodels sin datasource remoto y migración sin aplicar; sin usuarios/documentos reales, navegador/E2E, cambios de variables, commit/push ni despliegue. La operación autorizada posterior se detalla a continuación. [Activación y límites de reversión](flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada).

**Aplicación y verificación real autorizadas (31-12-2026):** preflight en conexiones CLI/runtime verifica mismo destino que Next/Storage, 44 migraciones completas con checksums coincidentes y única pendiente la de equipos. `pnpm exec prisma migrate deploy` 7.10.0 aplica solo `20261231010000_add_employee_schedule_teams`. Postflight por ambas conexiones: 45 completas, 0 pendientes/fallidas y checksums correctos; enum de dos equipos, columna no nula/default Cafetería, índice equipo/lunes válido y listo, índice anterior retirado; constraints/FKs conservados, seis tablas laborales con RLS sin políticas/grants PUBLIC/anon/authenticated y permisos servidor correctos.

SELECT conjunto sobre semana/bloques con `LIMIT 0` verifica columnas/consulta sin leer filas laborales. No se crean semanas/perfiles/nóminas de prueba ni se modifica ningún registro laboral; solo DDL e historial Prisma. Informe privado `employee-teams-migration-verification.json` en temporal OpenCode. No equivale a prueba de publicación/consulta HTTP, SQL concurrente ni despliegue; código aún local y sin commit/push.

## Detalles de factura al vincular en Gestoría

**31-12-2026, verificación local:** **1.518 pruebas aprobadas en 171 archivos, 0 fallos/pendientes**; TypeScript, ESLint y build correctos. Suite completa después del build y de generar Prisma, con DB local inoperante y Storage vacío:

```sh
env DATABASE_URL=postgresql://localhost:1/accounting_details_disabled DIRECT_URL=postgresql://localhost:1/accounting_details_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/accounting_details_disabled DIRECT_URL=postgresql://localhost:1/accounting_details_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

- [Detalles](../src/components/accounting/__tests__/accounting-capture-details.test.tsx): fechas distintas, información documental guardada, exenta/IVA estándar/otros tipos e IRPF, cuotas/totales sin recalcular, aliases, datos ausentes frente a cero real, valores inválidos y HTML como texto; sin campos editables.
- [Conciliación](../src/components/accounting/__tests__/accounting-reconciliation-panel.test.tsx): resumen invariable al seleccionar albaranes/transporte/entidad destino, cancelación sin escritura/peticiones adicionales y visibilidad en estados vinculada/gasto.
- [Panel integrado](../src/components/accounting/__tests__/accounting-panel.test.tsx): comparación de importes identificada por nombre accesible, distinguida de la nueva tabla fiscal.
- [API sugerencias](../src/app/api/gestoria/facturas/[id]/sugerencias/__tests__/route.test.ts): serialización de campos ya devueltos, sin consultas ni escrituras añadidas; Prisma simulado.

Informe privado `accounting-capture-details-vitest.json` en temporal OpenCode. Sin navegador/E2E, servicios ni datos reales, migraciones/seeds, cambios de variables, commit/push o despliegue. El GET mantiene sus efectos auxiliares previos; la nueva sección no convierte el flujo completo en lectura pura. [Alcance](components/accounting-capture-details.md).

## Validación documental desde el detalle

**31-12-2026, verificación local:** **1.506 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**. TypeScript, ESLint, validación Prisma y build correctos. Suite completa después de generar Prisma durante build, con DB local inoperante y Storage vacío:

```sh
env DATABASE_URL=postgresql://localhost:1/invoice_validation_disabled DIRECT_URL=postgresql://localhost:1/invoice_validation_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/invoice_validation_disabled DIRECT_URL=postgresql://localhost:1/invoice_validation_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/invoice_validation_disabled DIRECT_URL=postgresql://localhost:1/invoice_validation_disabled pnpm exec prisma validate
```

- [UI integrada](../src/components/inventory/__tests__/invoices-panel.test.tsx): validación de vinculadas en DRAFT/BORRADOR/IN_REVIEW/ISSUE; casilla/confirmación/cancelación, permisos/estados, sin editar/desvincular/pagar. Original ausente/subida separada, MIME/tamaño cliente, sin permiso/subida fallida, archivo conservado al fallar, sin reenvío tras subida correcta. Retención conservada, versión faltante/obsoleta, bloqueo mientras espera y recarga con nueva revisión.
- [API conformidad](../src/app/api/inventario/facturas/__tests__/lifecycle.test.ts): gestores con AUTHORIZE y resto de roles denegados, factura vinculada, sesión/periodo/adjunto/distribución, estados finales, CAS/versión y actor/fecha reales. Se comprueba que update no escribe totales/líneas/vínculos/pagos; fallo de auditoría da error, no éxito. Transacción simulada, no prueba de rollback o concurrencia SQL.
- [Detalle](../src/app/api/inventario/facturas/[id]/__tests__/route.test.ts): permisos de AUTHORIZE/REGISTER por entidad separados y respuesta `private, no-store`; edición/borrado y pagos históricos siguen protegidos.
- [Adjuntos](../src/app/api/pagos/adjuntos/__tests__/route.test.ts): multipart real en entorno Node, original para vinculada, permiso REGISTER, tamaño/MIME real, falta de configuración y eliminación compensatoria si falla metadata. Prisma/Storage simulados, sin subir un archivo real.

Se conservan todas las regresiones de retirada de pagos de facturas y de gastos/anticipos. Informe privado `invoice-validation-vitest.json` en temporal OpenCode. Sin SQL concurrente, datos reales, bucket remoto, navegador/E2E, migraciones/seeds, variables, commit/push ni despliegue. [Decisión y límites](flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).

## Registro de pagos de facturas retirado

**31-12-2026, verificación local:** **1.467 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**. TypeScript, ESLint, validación Prisma y build de producción correctos, sin modificar esquema/dependencias. Suite definitiva tras el build/generación de Prisma:

```sh
env DATABASE_URL=postgresql://localhost:1/invoice_payments_disabled DIRECT_URL=postgresql://localhost:1/invoice_payments_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/invoice_payments_disabled DIRECT_URL=postgresql://localhost:1/invoice_payments_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/invoice_payments_disabled DIRECT_URL=postgresql://localhost:1/invoice_payments_disabled pnpm exec prisma validate
```

- [Servicio](../src/lib/__tests__/payments.test.ts): 410 para INVOICE/FACTURA normalizados, solos/mezclados sin DB ni escrituras; dashboard sin consultar facturas y con pagos históricos; gastos completos/parciales/compatibilidad/sobrepago y anticipos/segregación preservados; indicador P1c nulo.
- [API pagos](../src/app/api/pagos/__tests__/workflow-routes.test.ts): parser/servicio real de retirada, sesión y documentos sin facturas. [Histórico y reversión](../src/app/api/pagos/[id]/__tests__/route.test.ts): detalle con aplicaciones de factura y anulación de pagos mixtos con compensación/recalculo previo. [Cierre](../src/app/api/pagos/__tests__/cash-and-close.test.ts): P1c persistido nulo sin consultar facturas.
- [Alta documental](../src/app/api/inventario/facturas/__tests__/lifecycle.test.ts) y [edición](../src/app/api/inventario/facturas/[id]/__tests__/route.test.ts): rechazo de fecha/importe/estado nuevos de pago, alta nula, PATCH sin reiniciar campos financieros incluso con defaults antiguos; conformidad/adjuntos y bloqueo de borrado por pagos previos intactos.
- UI pagos de esa fase: no ofrecía facturas ni desde dashboard obsoleto, conservaba pago de gasto. **Panel/pruebas retirados después**: [ficha histórica](components/payments-panel.md). [Facturas](../src/components/inventory/__tests__/invoices-panel.test.tsx), [formulario](../src/components/inventory/__tests__/invoice-form.test.tsx) y [OCR](../src/lib/__tests__/invoice-ocr.test.ts): sin captura de pagos/columna Pago ni deuda derivada del default; historial solo consulta y guardado documental/conformidad conservados.

Prisma/Auth/Storage simulados en la suite; sin base real, migración, seeds, prueba SQL concurrente, navegador/E2E ni despliegue. Informe completo privado `invoice-payments-removal-vitest.json` en temporal OpenCode. No commit/push ni cambios de variables de producción. [Decisión y límites](flows/payments.md#pagos-de-facturas-retirados).

## Aplicación autorizada del contador en Supabase

**30-12-2026:** se repiten **9 pruebas SQL locales** antes de aplicar. Preflight de catálogo/historial sobre ambas conexiones verifica mismo proyecto runtime/CLI/Storage, 43 migraciones completas sin fallidas/checksums divergentes, única pendiente la del contador y tabla destino ausente. Se aplica únicamente `20261230010000_add_authentication_rate_limits` con `prisma migrate deploy` **7.10.0**, en runner Linux temporal por incompatibilidad TLS del CLI nativo macOS; CA oficial y comprobación estricta, sin deshabilitar validación. No se modifican archivos de entorno ni configuración TLS del servicio.

Verificación remota posterior: **44 migraciones completadas, 0 pendientes/fallidas y 0 diferencias de checksum** en ambas conexiones. RLS, cero políticas cliente, sin grants PUBLIC/anon/authenticated, permisos servidor, tres constraints validados, dos índices y SELECT de las columnas nuevas `LIMIT 0`. Sin lectura de filas ni cambios de datos del negocio, sin contadores de prueba persistidos en remoto. Esto acredita esquema/permisos acotados, no HTTP de login, carga, comportamiento del pooler o navegación en producción.

Tras el build/generación de Prisma se repite suite aislada: **1.455 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build correctos. Audit completo y `--prod`: 0 avisos en esta instantánea. Los comandos de aislamiento son los de las secciones siguientes. Reportes JSON `security-auth-release-{vitest,audit,audit-prod}.json`, preflight/postflight y logs completos en el temporal privado de OpenCode, no en Git.

Migración aplicada no implica activación: memory, vinculación off y RRHH sin cambios. No push ni despliegue ejecutados; el usuario se reserva la publicación. Otros destinos deben comprobar su propia base antes de desplegar. [Plan](security-hardening.md).

## PostgreSQL local desechable sin coste de otro proyecto

**30-12-2026, autorización expresa de prueba local:** Docker Desktop existente arrancado, imagen oficial PostgreSQL **17.12/aarch64** descargada, base nueva/vacía en tmpfs y puerto solo 127.0.0.1. No se instalaron programas ni se creó/pausó/eliminó ningún proyecto Supabase. No se usaron datos reales. El script rechazó por diseño daemon remoto y la configuración rechaza destino remoto, nombre no reservado y bases ya pobladas.

```sh
# Con Docker Desktop abierto, desde la raíz:
pnpm test:postgres:local
```

[Script](../scripts/test-postgres-local.mjs) → [configuración separada](../vitest.postgres.config.mts) → [suite SQL real](../tests/postgres/authentication-rate-limit.test.ts). No lee `.env`, reutiliza dependencias Node existentes y genera su propia conexión/contraseña temporal. Puede descargar la imagen oficial de la familia 17 si falta; guarda versión y digest para identificar lo probado. No ejecuta seeds ni el historial general Prisma; aplica únicamente la migración de contadores en la base vacía. La suite habitual no incluye estas pruebas de integración.

Resultado: **9 pruebas SQL aprobadas**, en dos ejecuciones posteriores a la corrección. Migración/index/checks, RLS local y denegación de SELECT/INSERT/UPDATE/DELETE a roles anon/authenticated sintéticos, adaptador Prisma real, saturación sin extender ventana, caducidad, 32 intentos simultáneos de dos pools independientes, limpieza máxima de 100 filas, SKIP LOCKED y denegación ante lock_timeout sin incrementar contador. No demuestra el pooler, roles efectivos ni capacidad del Supabase remoto.

Primer pase: 8 pruebas SQL correctas y fallo al reiniciar ventana caducada. Se corrigió el redondeo al almacenar TIMESTAMPTZ(3): el deadline se trunca a milisegundos antes de persistir, evitando que CEIL produzca un segundo extra y el validador lo rechace. Regresión del contrato SQL añadida. Prueba real de los dos pases correctos en temporales privados `postgres-security-Hv6VKp/vitest.json` y `postgres-security-M6y1Nh/vitest.json`, con versión/digest. Contenedores y redes temporales retirados.

Regresión final: **1.455 pruebas habituales aprobadas en 170 archivos**, TypeScript, ESLint, Prisma y build correctos; suite después de regenerar Prisma. Un pase simultáneo con Docker dio un fallo de foco UI en el test contable existente; la suite completa se repitió después, sin cambiar ese código/test, con 0 fallos. Informe definitivo `security-postgres-local-vitest-final.json` en el temporal privado de OpenCode.

No se han aplicado migraciones en Supabase, cambiado variables remotas, activado PostgreSQL distribuido/passkeys/RRHH ni hecho commit/push/despliegue. El usuario informó PostgreSQL 17.6 remoto; la prueba local usa 17.12 y no certifica el entorno remoto. Faltan validación de configuración/capacidad remota y navegadores antes de activar controles. [Plan](security-hardening.md).

## Continuidad sin servicios nuevos

**30-12-2026, segunda fase local:** **1.455 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**; TypeScript, ESLint, Prisma y build correctos. Audit completo y producción sin avisos en esta instantánea. Sin cambios de dependencias ni lockfile; solo Supabase existente, Auth.js conservado.

```sh
env DATABASE_URL=postgresql://localhost:1/security_supabase_disabled DIRECT_URL=postgresql://localhost:1/security_supabase_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm build
env DATABASE_URL=postgresql://localhost:1/security_supabase_disabled DIRECT_URL=postgresql://localhost:1/security_supabase_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= AUTH_RATE_LIMIT_BACKEND=memory PASSKEY_BROWSER_BINDING=off pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/security_supabase_disabled DIRECT_URL=postgresql://localhost:1/security_supabase_disabled pnpm exec prisma validate
pnpm audit --json
pnpm audit --prod --json
```

Suite definitiva después del build y regeneración Prisma, sin concurrencia entre generación y tests. Informes completos temporales privados `security-supabase-{vitest,audit,audit-prod}.json` en el directorio de OpenCode.

- [Backend](../src/lib/__tests__/authentication-rate-limit.test.ts): predeterminado en memoria sin consultas/fetch, upsert parametrizado con hash, límites de tiempo, limpieza acotada, rechazo de resultados inválidos, tabla/pool no disponibles y ausencia de degradación silenciosa o proveedor Redis. Las consultas y la transacción son simuladas.
- [Migración](../src/lib/__tests__/authentication-rate-limit-migration.test.ts): contrato estático aditivo, tabla/index nuevos, sin DML/FKs a datos operativos; checks, RLS/revocación de grants y sin funciones privilegiadas/RPCs. Generada mediante diff de datamodels **sin datasource**; estos tests no ejecutan SQL.
- [Vinculación de navegador](../src/lib/__tests__/passkey-browser-binding.test.ts): flujo por defecto intacto, cookie privada, simultaneidad de challenges bajo la misma cookie, rechazo de navegador distinto/sin cookie, reto modificado, secreto/modo erróneos y cookies duplicadas.
- [WebAuthn](../src/app/api/passkeys/__tests__/credential-format.test.ts): credencial sintética existente con firma/verificación real de SimpleWebAuthn, sin reescribir ID/clave pública, con opción off y required; cookie obligatoria solo en required. [Proveedor](../src/lib/__tests__/auth-passkey.test.ts) y [canje](../src/app/api/auth/passkey-signin/__tests__/route.test.ts): validación también en proveedor, no solo ruta propia, y límites por dirección antes del contador de cuenta.

Primer pase detectó un fallo de codificación del challenge en la integración sintética; corregido enviando bytes a SimpleWebAuthn, no un string que la biblioteca recodifica. Suite final correcta. No hay PostgreSQL local ni Docker operativo, y no se usó la base en funcionamiento como laboratorio: **sin prueba real de consulta SQL, migración, RLS ni contadores concurrentes**. Tampoco navegador/HTTP real ni despliegue. Backend distribuido y vinculación siguen apagados; verificar esas garantías antes de activarlos, siguiendo el [plan y rollback](security-hardening.md).

La nueva fase prepara una migración opcional, a diferencia de `8907bb2`; no se ha aplicado. Cambiar a postgres sin migrar/verificar deniega nuevos logins. Nunca hacerlo a ciegas durante operativa. No se cambiaron contraseñas, permisos, sesiones ni datos reales.

## Refuerzo de seguridad por fases

**30-12-2026, primera fase `8907bb2` (histórica):** **1.433 pruebas aprobadas en 168 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build de producción Next 16.5.3 correctos. `pnpm audit --json` y `pnpm audit --prod --json`: **0 avisos en todas las severidades**, una instantánea del registro, no una certificación. Redis se preparó sin activar; después se retiró por la decisión de usar solo Supabase. Los archivos de tests enlazados evolucionan con la fase posterior.

```sh
env DATABASE_URL=postgresql://localhost:1/security_hardening_disabled DIRECT_URL=postgresql://localhost:1/security_hardening_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
env DATABASE_URL=postgresql://localhost:1/security_hardening_disabled DIRECT_URL=postgresql://localhost:1/security_hardening_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/security_hardening_disabled DIRECT_URL=postgresql://localhost:1/security_hardening_disabled pnpm exec prisma validate
pnpm audit --json
pnpm audit --prod --json
```

Suite definitiva después de regenerar Prisma durante el build, sin ejecución simultánea. Informes JSON completos en el directorio temporal privado de OpenCode, no en el repositorio público.

- [Política de contraseñas](../src/lib/__tests__/password-policy.test.ts) y [rutas de cuentas](../src/app/api/admin/__tests__/users-routes.test.ts): alta/reset coherentes, Unicode, espacios, longitud UTF-8 sin truncado, normalización de email, auditoría sin secretos y propagación del fallo dentro de la transacción simulada.
- [JWT](../src/lib/__tests__/auth-passkey.test.ts): corte absoluto de sesiones nuevas, ventana de transición al renovar tokens anteriores sin moverla en nuevos refrescos, rechazo de timestamp inválido y revocación/reactivación conservada.
- [Origen](../src/lib/__tests__/request-security.test.ts) y [withAuth](../src/lib/__tests__/with-auth.test.ts): origen ajeno/cross-site rechazado antes de ejecutar escrituras, sin confiar en host reenviado; compatibilidad de clientes sin Origin.
- [Límites](../src/lib/__tests__/authentication-rate-limit.test.ts): memoria compatible, comando Redis atómico sin identificador en claro, TTL/counter inválidos, caída/configuración incompleta denegadas sin degradar a memoria. **Fetch simulado; no se ha ejecutado EVAL en un Redis real.**
- [RRHH](../src/lib/__tests__/payroll-access.test.ts), [API](../src/app/api/empleados/__tests__/routes.test.ts), [servicio](../src/lib/__tests__/employee-profile-service.test.ts) y [UI](../src/components/employees/__tests__/employee-area.test.tsx): legacy intacto, IDs nominativos restringidos, propiedad de empleado, sin cargar metadatos cuando se deniega, calendario/perfil separados y auditoría antes de servir PDF; fallo de auditoría impide entrega.

No se ejecutaron migraciones, seeds ni lecturas/escrituras reales. Prisma/Auth/Storage/Redis simulados; las pruebas no demuestran rollback SQL, RLS remoto, coordinación entre instancias, enrolamiento MFA, navegación/E2E ni despliegue. GitHub Actions/Dependabot preparados pero no ejecutados en remoto. Redis y RRHH restringido siguen sin activar; [plan y participación humana pendiente](security-hardening.md).

Vitest emite un aviso no bloqueante sobre el futuro cambio de `configLoader: 'native'` en Vite; no se ha migrado la configuración de módulos como parte de esta corrección de seguridad.

## Gastos corrientes sin autorización

**30-12-2026:** **1.391 pruebas aprobadas en 164 archivos, 0 fallos/pendientes**. TypeScript, ESLint, validación Prisma y build de producción correctos.

```sh
env DATABASE_URL=postgresql://localhost:1/expense_test_disabled DIRECT_URL=postgresql://localhost:1/expense_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
env DATABASE_URL=postgresql://localhost:1/expense_test_disabled DIRECT_URL=postgresql://localhost:1/expense_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/current-expenses-no-authorization-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/expense_test_disabled DIRECT_URL=postgresql://localhost:1/expense_test_disabled pnpm exec prisma validate
```

Suite definitiva de esa fase tras build, sin regeneración simultánea. [Estados](../src/lib/__tests__/current-expenses.test.ts): REGISTERED/REGISTRADO, compatibilidad pendientes/autorizados y no reactivación de otros estados. [Servicio](../src/lib/__tests__/payments.test.ts): entonces conservaba ejecución y ahora rechaza nuevas altas por retirada posterior del módulo. [API](../src/app/api/pagos/__tests__/workflow-routes.test.ts): 410 autenticado sin escrituras; listados pagables ahora vacíos. [Reversión](../src/app/api/pagos/[id]/__tests__/route.test.ts), [alta de turno](../src/app/api/shifts/[shiftId]/gastos/__tests__/route.test.ts), [exportación](../src/app/api/dashboard/export-gestoria/__tests__/route.test.ts), [seguimiento](../src/components/inventory/__tests__/current-expenses-tracking.test.tsx) y páginas conservados. [Ficha histórica del panel retirado](components/payments-panel.md).

La suite anterior no ejecutó migraciones ni consultas/mutaciones contra servicios reales. Las pruebas anteriores de autorización de gastos se sustituyen por regresiones de su retirada, sin retirar las de anticipos/facturas. Sin E2E/navegador, SQL concurrente ni despliegue.

**Verificación de activación separada (30-12-2026, autorizada):** preflight confirmó única migración pendiente y 42 anteriores con checksum correcto. `pnpm exec prisma migrate deploy` aplicó `20261230000000_register_current_expenses_without_authorization`; `pnpm exec prisma migrate status` quedó al día. Consulta posterior del historial: **43 completadas, 0 pendientes/fallidas y 0 diferencias de checksum**. Cast a `CurrentExpenseStatus` de `REGISTRADO` correcto; SELECT runtime sobre CurrentExpense filtrando el nuevo estado con `LIMIT 0` correcto, en solo lectura y sin leer filas de gastos. `pnpm exec prisma generate` correcto. No se insertaron/modificaron gastos ni se verificó el flujo HTTP/despliegue de Vercel. Esta evidencia de catálogo no equivale a una prueba real de registro/pago.

## Acumulación laboral desde 2026

**30-12-2026:** **1.357 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; 13 casos nuevos. TypeScript, ESLint y build de producción correctos, con servicios reales aislados.

```sh
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-carryover-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

Suite después del build que regenera Prisma, no simultánea. [Reglas](../src/lib/__tests__/employee-profile.test.ts): pendientes ordinarios y compensatorios desde 2026, varios años sin tope/caducidad, exclusión de años anteriores, alta parcial/futura, cruce de año, déficits, reservas, previsiones y recálculo sin duplicados. [Servicio](../src/lib/__tests__/employee-profile-service.test.ts): lectura por perfil desde 2026, vacaciones no anuladas y listas/nóminas limitadas al año seleccionado, sin escrituras. [UI](../src/components/employees/__tests__/employee-area.test.tsx): acumuladas separadas e incluidas en disponibles y aviso de arrastre previsto para años futuros.

Sin consultas/mutaciones reales, esquema/migraciones, navegador/E2E, SQL concurrente ni comprobación de despliegue. Las pruebas usan datos ficticios; no certifican que el histórico real esté completo.

## Selector de perfiles con acceso activo

**29-12-2026:** **1.344 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; tres casos nuevos. TypeScript, ESLint y build de producción correctos.

Suite aislada, con el cliente Prisma generado y sin regenerarlo a la vez:

```sh
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-directory-active-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
```

[API](../src/app/api/empleados/__tests__/routes.test.ts): directorio filtrado por rol/versión activa, cuentas reactivadas admitidas, solo id/nombre/email, vacío y ausencia de escrituras. [UI](../src/components/employees/__tests__/employee-area.test.tsx): sin activos no monta selector ni carga un perfil. Sin consultas/mutaciones reales, esquema/migraciones, navegador o despliegue. Incluye el trabajo local anterior.

## Mi horario personal y separación de jornadas

**29-12-2026:** **1.341 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**, 17 casos nuevos; TypeScript, ESLint y build de producción correctos.

```sh
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
# Después de terminar el build/generación de Prisma:
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-personal-schedule-vitest.json
```

Cobertura en [API](../src/app/api/empleados/horarios/__tests__/route.test.ts), [servicio](../src/lib/__tests__/employee-schedule-service.test.ts), [perfil](../src/components/employees/__tests__/employee-area.test.tsx) y [calendario](../src/components/employees/__tests__/employee-weekly-schedule.test.tsx): `userId` validado, gestor con seleccionado, empleado solo propio/403 ajeno, filtros servidor en identidad/bloques/ausencias, consulta histórica autorizada/404, pestañas sin duplicar formulario, consulta sin controles y aborto al cambiar persona.

Servicios reales aislados; no se consultaron registros reales ni se cambió esquema/aplicaron migraciones. Incluye el trabajo local anterior de redimensionado y filtrado activo. No demuestra navegador/E2E, concurrencia real ni despliegue.

## Cuadrante limitado a cuentas activas

**29-12-2026:** **1.324 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; seis casos nuevos. TypeScript, ESLint y build de producción correctos. Incluye los cambios previos de redimensionado del mismo árbol local.

```sh
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
# Después del build/generación de Prisma, no a la vez:
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-schedule-active-vitest.json
```

En [persistencia simulada](../src/lib/__tests__/employee-schedule-service.test.ts) se verifican filtros de empleados/bloques/vacaciones, PUT/POST para cuenta revocada, `FOR SHARE` antes de consultar estado, conservación de bloques ocultos y compatibilidad del filtro no negativo con reactivación. El primer intento paralelo al build falló al importar el cliente durante su regeneración; la repetición secuencial fue correcta. No equivale a ejecutar bloqueos SQL reales.

Sin consultas/modificaciones de cuentas reales, cambios de esquema, migraciones, navegador/E2E ni despliegue. No se añadieron nombres reales a fixtures ni se alteró el acceso a históricos desde Perfiles y nóminas.

## Redimensionado de bloques y franja 06:30–21:30

**29-12-2026:** **1.318 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**, 14 casos nuevos. TypeScript, ESLint y build de producción correctos.

```sh
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-schedule-resize-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
```

Pruebas de límites/franja/vecinos/horarios históricos en [reglas](../src/lib/__tests__/employee-schedule.test.ts); previsualización, aplicación sin formulario, PUT solo al publicar, teclado, puntero ajeno, cancelación/Escape/pérdida de captura, conservación de formulario y ausencia de tiradores para empleados en [UI](../src/components/employees/__tests__/employee-weekly-schedule.test.tsx). Pointer Events y captura simulados; no se verificó navegador real/arrastre táctil.

Servicios reales aislados durante suite/build. Sin cambios de contrato API/esquema, sin migraciones ni lectura/escritura de datos reales; sin despliegue. Prisma se validó en la entrega anterior.

## Calendario semanal y confirmación explícita de festivos

**29-12-2026:** **1.304 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**, 51 casos adicionales; TypeScript, ESLint, validación Prisma y build de producción correctos.

```sh
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-schedule-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled pnpm exec prisma validate
env DATABASE_URL=postgresql://localhost:1/schedule_test_disabled DIRECT_URL=postgresql://localhost:1/schedule_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm build
```

Cobertura nueva: semanas lunes–domingo/años/bisiestos, horas/solapes/fechas/volumen, segmentos exactos de cobertura, publicación atómica/revisión/locks simulados, consultas de propiedad/roles/ausencias, confirmación de festivo idempotente y conservación de horario/notas, protección del alta frente a bloques publicados, UI de arrastre y alternativa formulario, error 409 sin perder cambios, aborto/reintento/advertencia de borrador y confirmación rápida de jornada.

Fuentes: [reglas](../src/lib/__tests__/employee-schedule.test.ts), [persistencia simulada](../src/lib/__tests__/employee-schedule-service.test.ts), [API](../src/app/api/empleados/horarios/__tests__/route.test.ts), [UI](../src/components/employees/__tests__/employee-weekly-schedule.test.tsx).

La suite/build no usan servicios reales. La corrección autorizada de seis festivos se verificó separadamente en la base configurada y se describe en [mantenimiento](maintenance.md), no demuestra un flujo HTTP de publicación. Migración semanal generada/revisada sin datasource y posteriormente aplicada con autorización: única pendiente, checksums anteriores correctos; dos tablas con RLS, cero políticas/grants cliente, cuatro CHECK y acceso runtime `LIMIT 0`. No se verificó navegador real, arrastre táctil, SQL concurrente ni despliegue. No se publicaron semanas de ejemplo en servicios reales.

## Compensación por festivos trabajados

**29-12-2026:** suite completa con **1.253 pruebas aprobadas en 159 archivos, 0 fallos/pendientes**; TypeScript y ESLint correctos. Añade 13 regresiones: día extra fuera del tope ordinario, fechas válidas/alta/año/corte, no anticipar festivos futuros, no duplicar al guardar, correcciones, saldo conjunto tras consumo, servicio y desglose/recarga UI al guardar asistencia.

```sh
env DATABASE_URL=postgresql://localhost:1/employee_test_disabled DIRECT_URL=postgresql://localhost:1/employee_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-holiday-vitest.json
pnpm exec tsc --noEmit --incremental false
pnpm lint
```

Prisma/autenticación/red simulados y servicios reales aislados. No se cambió esquema ni se ejecutaron migraciones; no se consultaron/modificaron registros reales, ni se verificó build, navegador o despliegue de esta regla. Las comprobaciones de infraestructura de abajo pertenecen a operaciones anteriores, no a esta ejecución.

## Activación del depósito privado de nóminas

29-12-2026: diagnóstico real mediante `getBucket` con la clave servidor ya configurada: `Bucket not found`. Con autorización expresa se creó `employee-documents` mediante el SDK, privado, solo PDF y máximo 6291456 bytes.

Lectura de configuración con SDK y consultas READ ONLY de catálogo verificaron privacidad/límites/MIME, `storage.objects` con RLS activo y cero políticas. No se añadieron permisos públicos ni se abrieron/subieron nóminas. No se cambiaron fuentes de aplicación ni se reejecutó Vitest; la suite de 1.240 pruebas es evidencia anterior. No es una prueba de descarga/carga de nóminas reales ni de sesión HTTP.

## Verificación posterior de la migración laboral

28-12-2026, por autorización expresa: `prisma migrate deploy` aplicó únicamente `20261228000000_add_employee_profiles` a la base Supabase configurada. Preflight confirmó que era la única pendiente y que no existían las tablas nuevas. SQL envuelto en transacción con límites de bloqueo/ejecución.

Prisma confirma esquema al día; cliente regenerado. Consultas de catálogo comprobaron cuatro tablas con RLS activo, sin SELECT de `anon`/`authenticated` ni políticas cliente, y registro de migración finalizado. La conexión runtime pudo hacer SELECT `LIMIT 0` en las cuatro tablas, sin leer filas de empleados.

No se introdujeron perfiles, vacaciones ni nóminas de prueba. Bucket `employee-documents` ausente y clave servidor no configurada en el entorno local revisado. Sin verificación de carga/descarga Storage real, sesiones HTTP de empleados, navegador, concurrencia real o despliegue de código. La suite siguiente es la ejecución previa, no una repetición tras migrar.

## Ejecución anterior: Perfil laboral/Equipo

**28-12-2026**, tras Perfil laboral/Equipo: **1.240 pruebas aprobadas en 159 archivos, 0 fallos, 0 pendientes**. También pasaron TypeScript, ESLint y validación del esquema Prisma:

```sh
pnpm exec tsc --noEmit --incremental false
pnpm lint
git diff --check
```

La suite se ejecutó con:

```sh
env DATABASE_URL=postgresql://localhost:1/employee_test_disabled DIRECT_URL=postgresql://localhost:1/employee_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/employee-profile-vitest.json
```

El informe es temporal y local; no es un archivo requerido para usar el repositorio. Al repetir, elegir un destino local aprobado y mantener servicios aislados. No se ejecutó build ni navegador/E2E ni se inspeccionaron datos reales o despliegue.

El aviso de duplicados (26-12-2026) pasó 1.163 pruebas en 154 archivos; Perfil añade **77 casos y 5 archivos**. La separación de Gastos anterior (21-12-2026) pasó 1.145 pruebas.

En la fase de implementación se generó el cliente Prisma y se validó el esquema con URLs locales no operativas. La migración se obtuvo con `prisma migrate diff` entre el esquema anterior y el nuevo, sin datasource ni ejecución SQL; se añadieron checks/RLS/revocación de grants al SQL versionado. En esa fase no se aplicó ni se verificó contra servicios reales; la aplicación y verificación posterior figuran arriba.

Regresiones recientes:

- Composición/carga/loading de Gastos para admin/socio, Facturas sin consultas de gastos, menú móvil/escritorio y acceso por proxy.
- Sugerencias por proveedor explícito/nombre único, nombre ambiguo, proveedor guardado/no existente y ausencia de escrituras en consulta explícita.
- Cambio/actualización/reintento de proveedor y descarte de respuestas antiguas del panel; validación fiscal conservada al vincular.
- Duplicado antes de escribir en POST/PATCH, normalización de número/NIF entrantes, exclusión del propio ID, confirmación explícita y nuevas coincidencias. Dos solicitudes concurrentes coordinadas con bloqueo transaccional **simulado**, sin prueba real de PostgreSQL.
- Formulario preservado, detalles/autor y foco en aviso, cancelación sin otra escritura, invalidación al editar, Enter sin confirmación y alerta persistida visible en listado.
- Perfil laboral: prorrateo en meses de distinta duración/bisiestos, límite anual, periodos entre años, devengo frente a previsión y saldos negativos; fecha local Madrid.
- Propiedad/roles en perfil y nóminas, empleado sin mutaciones/directorio, gestor autorizado, PDFs reales/6 MiB, compensación al fallar metadatos, retirada y caché privada.
- Jornadas/versiones/solapamientos/fechas y auditoría con Prisma simulado; UI de consulta/gestión, errores, selección y respuestas obsoletas; menús móvil/escritorio y proxy.

Fuentes de Perfil: [reglas](../src/lib/__tests__/employee-profile.test.ts), [persistencia simulada](../src/lib/__tests__/employee-profile-service.test.ts), [bucket privado simulado](../src/lib/__tests__/employee-storage.test.ts), [API](../src/app/api/empleados/__tests__/routes.test.ts), [UI](../src/components/employees/__tests__/employee-area.test.tsx). Las pruebas no demuestran descarga en navegador, privacidad de infraestructura real ni cumplimiento laboral.

Archivos concretos en la [guía para LLM](LLM_GUIDE.md#verificar-y-entregar-sin-perder-contexto).

## Resultado histórico de la revisión documental inicial

**19-12-2026**, revisión `cc0b69ab07f7e9a85896d886cfdcbf126d8c9bc5`: Vitest completó **1.080 pruebas aprobadas, 0 fallos, 0 pendientes**. Había **148 archivos** `src/**/*.test.{ts,tsx}`. El reporte JSON contabiliza 303 suites (incluye agrupaciones internas), no 303 archivos.

Se revisó el aislamiento de tests y se ejecutó:

```sh
env DATABASE_URL=postgresql://localhost:1/documentation_test_disabled DIRECT_URL=postgresql://localhost:1/documentation_test_disabled SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_SUPABASE_URL= pnpm exec vitest run --reporter=json --outputFile=/private/var/folders/tk/p3qdrjk10fsbpz9rxznw76840000gn/T/opencode/fans-vitest.json
```

Las conexiones se sustituyeron por un destino local no operativo y se vació configuración Storage. No se ejecutaron operaciones contra base o servicios de la aplicación. El informe temporal no se incorpora al repositorio.

## Infraestructura

[vitest.config.ts](../vitest.config.ts): jsdom, setup con Testing Library/jest-dom y alias `@`; incluye tests bajo src. Cobertura V8 configurada **sin umbral mínimo**. No se ejecutó cobertura; no se declara porcentaje.

## Cobertura funcional observada por lectura

- Librerías: dinero, aliases/enums, mayúsculas, precios/códigos/productos, albaranes y sus importes, conteos, recetas/costes/consumos, fondo, OCR/parsers, capturas/cotejo/exportación, validación de cupones y reglas de pagos.
- Rutas con Prisma/auth/storage simulados: login/passkeys/usuarios, turnos y gastos, CRUD catálogo/recepciones/conteos/facturas, gestoría/vínculos, producción/mermas, pagos/autorizaciones/periodos/conciliación.
- Componentes y hooks: formularios, paneles, menús, encargos, cierre/OCR, filtros y carga de datos.
- Algunos contratos se comprueban con fixtures o inspección del código. Pasar una prueba simulada **no demuestra** restricciones SQL remotas, bloqueo concurrente real o políticas RLS.

Para localizar pruebas concretas: buscar el nombre de módulo en `src/**/__tests__` o `src/**/*.test.*`; las fichas enlazan la fuente de implementación y el flujo para orientar la búsqueda.

## Puntos de entrada a las pruebas

| Área | Archivos representativos verificables |
|---|---|
| Fondo y propagación | [fund](../src/lib/__tests__/fund.test.ts), [shift-fund](../src/lib/__tests__/shift-fund.test.ts) |
| Gastos/históricos/permisos/retirada de pagos | [payments](../src/lib/__tests__/payments.test.ts), [payments-http](../src/lib/__tests__/payments-http.test.ts), [rechazo de nuevas altas](../src/lib/__tests__/payments-module-retirement.test.ts) |
| Catálogo y fórmulas | [product-pricing](../src/lib/__tests__/product-pricing.test.ts), [product-code](../src/lib/__tests__/product-code.test.ts), [ProductForm](../src/components/inventory/__tests__/product-form.test.tsx) |
| Recetas/producción | [recipe-control](../src/lib/__tests__/recipe-control.test.ts), [recipe-costing](../src/lib/__tests__/recipe-costing.test.ts), [production-calculations](../src/lib/__tests__/production-calculations.test.ts) |
| Documentos y conciliación | [invoices](../src/lib/__tests__/invoices.test.ts), [accounting-invoices](../src/lib/__tests__/accounting-invoices.test.ts), [accounting-reconciliation](../src/lib/__tests__/accounting-reconciliation.test.ts) |
| OCR | [document-ocr](../src/lib/__tests__/document-ocr.test.ts), [delivery-note-ocr](../src/lib/__tests__/delivery-note-ocr.test.ts), [shift-close-ticket](../src/lib/__tests__/shift-close-ticket.test.ts) |
| Exportación | [accounting-export](../src/lib/__tests__/accounting-export.test.ts), [csv](../src/lib/__tests__/csv.test.ts) |
| Cupones/acceso | [coupons](../src/lib/__tests__/coupons.test.ts), [coupon-validation](../src/lib/__tests__/coupon-validation.test.ts), [auth-passkey](../src/lib/__tests__/auth-passkey.test.ts) |

Son accesos representativos, no una afirmación de cobertura integral por archivo. El inventario inicial de 148 incluía también handlers, hooks e infraestructura; el último total registrado es 159.

## Límites de verificación

- Build, servidor Next o despliegue. Lint y typecheck no se ejecutaron en la revisión inicial, pero sí en la última verificación indicada arriba.
- E2E de navegador, móviles, lectura de cámara o hardware WebAuthn.
- OCR con documentos reales ni exactitud fiscal de cada proveedor.
- Rendimiento, concurrencia real PostgreSQL, estado/aplicación de migraciones.
- Bucket, permisos RLS/Data API, envío real WhatsApp o cuentas bancarias.

## Regresión prioritaria

1. No duplicar fondo al aportar con turno abierto; propagación de gasto histórico; reapertura/revisión.
2. Gasto nuevo/editado registrado sin aprobación, pendientes históricos compatibles y endpoint antiguo 410 sin escribir; periodo cerrado y aplicaciones bloquean cambios. No retirar conformidad/autorización ni segregación de facturas/anticipos.
3. Pago concurrente sin sobreaplicar ni saldo efectivo insuficiente; conciliación/anulación segregadas.
4. Producción pendiente de revisión publica una sola vez; reversa no se duplica; receta con historia crea versión.
5. Recepción/conteo no actualizan libro accidentalmente; OCR no fuerza datos no revisados.
6. Vinculación simultánea/idempotente, número+NIF, desvinculación conserva factura; exportación sin duplicar captura vinculada.
7. Canje simultáneo único y compartir repetido no prolonga vigencia.
8. Facturas no vuelve a montar/consultar gastos; ambas rutas dedicadas conservan el formulario, el menú y los permisos.
9. El proveedor visible en conciliación coincide con la lista consultada; refresco conserva proveedor y fallo/respuesta obsoleta no recupera albaranes anteriores.
10. Duplicados no se persisten antes de revisión; confirmar no permite omitir coincidencias nuevas. El bloqueo previo a la consulta debe mantenerse en ambos endpoints y con visibilidad `ReadCommitted`.
11. Perfil personal no puede leer/escribir datos ajenos ni descargar nóminas retiradas; no convertir horario/caja en asistencia, ni previsión anual en devengo. No activar PDFs con bucket público o sin revisión de políticas.

Volver: [índice](README.md) · [desarrollo](development.md).
