# Guía de contexto y continuidad para LLM

Último contraste documental: **31-12-2026**. Esta guía orienta el trabajo; no sustituye la implementación ni certifica despliegues. Empezar por [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) para conceptos e invariantes.

## Lectura mínima antes de cambiar código

1. [AGENTS.md](../AGENTS.md) y guías de la versión instalada de Next en `node_modules/next/dist/docs/`.
2. `git status --short --branch` y el diff del área: puede haber cambios locales de tareas anteriores. No asumir que una función descrita está publicada ni descartar cambios ajenos.
3. La ficha de [página](pages/README.md), [componente](components/README.md), [flujo](flows/README.md) y [API](api/README.md) afectados; después sus fuentes enlazadas.
4. [Reglas](business-rules.md), [datos](data-model.md) y pruebas del área si hay cálculos, permisos o persistencia.
5. [Mantenimiento](maintenance.md) y [pruebas](testing.md): fechas, evidencia y límites. Las secciones de la revisión inicial son históricas.

Ante una contradicción, contrastar código y migraciones y corregir la documentación. No «reparar» datos para hacerlos coincidir con una descripción o con un resultado supuesto.

## Decisiones que explican el estado actual

| Decisión | Estado y motivo | Fuente |
|---|---|---|
| Rectificar depósitos sin borrar el original | Implementación local aprobada: gestores introducen importe real/motivo, revisan impacto y confirman con versión de depósito/fondo/turno. Ledger separado, saldo del abierto o pendiente una sola vez para próxima apertura/reapertura; no recalcula cierres anteriores ni representa retirada/gasto. Nueva migración aplicada/verificada con autorización posterior, 47 al día; coordinar despliegue, no editar SQL aplicado. Ningún dato/rol real consultado o corregido | [Flujo/activación](flows/shifts-fund.md#corregir-una-aportación) |
| Una persona puede trabajar en ambos equipos | Implementación local aprobada: pertenencias configurables en un único perfil, independientes del rol; fallback habitual si no configurado. Compartida en paletas, referencias ajenas de solo consulta sin cobertura propia, horario personal combinado. Locks de persona y solapes cruzados en publicación; vacaciones/festivos únicos. Migración aplicada/verificada con autorización posterior, 46 al día; no se consultaron/configuraron personas reales. Coordinar despliegue, no editar SQL aplicado | [Flujo/activación](flows/employee-profile.md#equipos-compartidos) |
| Perfil completo y horarios de Obrador | Confirmado por el usuario: mismos datos/reglas y franja 06:30–21:30. Equipos separados por rol, semanas/festivos/revisiones/publicaciones independientes, borradores conservados. Consulta propia desde `/obrador/perfil`, sin caja/gestión. Migración de equipos aplicada/verificada con autorización posterior, 45 al día; código todavía local. Conservar semanas existentes como Cafetería y coordinar despliegue | [Activación](flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada) |
| Mostrar detalles de factura al vincular albaranes | Solo consulta, no formulario nuevo: fechas/concepto/origen/entidad original, forma de pago documental, desglose IVA/IRPF/totales guardados, sin recalcular/importar datos desde albaranes ni añadir consultas/escrituras. GET conserva efectos auxiliares previos | [Componente](components/accounting-capture-details.md) |
| Validar facturas vinculadas desde detalle | Validación explícita separada de edición: gestor + AUTHORIZE, adjunto (REGISTER para subir), revisión/confirmación y versión actual; 409 obliga recargar. Conformidad/auditoría registran validador real y fecha, sin corregir atribuciones históricas ni registrar pagos | [Flujo](flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura) |
| Retirar el registro de pagos de facturas | Decisión posterior: facturas/conformidad/adjuntos/Gestoría conservados; no nuevos pagos ni captura de fecha/importe pagado. INVOICE/FACTURA devuelve 410, también mezclado, sin DB. Historial y operaciones autorizadas sobre pagos previos intactos; P1c `null`. Sin migración, variable ni despliegue en esta entrega | [Flujo](flows/payments.md#pagos-de-facturas-retirados) |
| Separar Gastos corrientes de Facturas | Implementado: dos pantallas propias, sin duplicar registros. La convivencia de ambos paneles bajo «Facturas» generaba confusión | [Contexto y mapa](PROJECT_CONTEXT.md#mapa-financiero-actual), [páginas](pages/README.md) |
| Gastos sin aprobación; ejecución en Pagos | Nueva decisión del 30-12-2026: gasto alta/edición REGISTERED, sin AUTHORIZE ni cola de aprobación; antiguos pendientes/autorizados compatibles, rechazos no reactivados. EXECUTE y controles financieros permanecen, facturas/anticipos conservan circuito propio. Migración aditiva aplicada/verificada con autorización en la base configurada; despliegue no comprobado | [Flujo y activación](flows/payments.md) |
| Coordinar proveedor y albaranes en Gestoría | Corrección local con regresiones: el proveedor visible podía no ser el consultado; cambiarlo ahora recarga sus albaranes | [Flujo contable](flows/accounting.md), [panel](components/accounting-reconciliation-panel.md) |
| Advertir duplicados de captura antes de persistir | Implementado: 409 con coincidencias; continuar requiere confirmación explícita. POST/PATCH serializados por identidad. No se eliminan históricos ni se impone UNIQUE | [Duplicados](flows/accounting.md#aviso-de-duplicado-antes-de-guardar), [API](api/accounting.md) |
| No tratar nombre/OCR como prueba fiscal | Implementado: nombre exacto único permite revisar; vincular conserva NIF o motivo explícito de excepción | [Reglas](business-rules.md), [conciliación](../src/lib/accounting-reconciliation.ts) |
| Un mismo código, instalaciones/bases independientes por cliente | Dirección de producto; el runtime configura una instalación, no organizaciones compartiendo base. No se ha aprovisionado aquí una segunda instalación | [Arquitectura objetivo](modularization/target-architecture.md), [capacidades](modularization/commercial-capabilities.md) |
| Modularizar progresivamente, con Cupones como piloto | Implementado solo para ese perímetro; todos los módulos siguen activos por defecto. Los legacy no pueden desactivarse aún | [Catálogo real](../src/application/module-catalog.ts), [configuración](../src/application/customer-capabilities.ts) |
| No integrar cobro comercial ni multitenancy implícitos | Fuera del alcance implementado. Los pagos operativos de la cafetería no son cobros por licencias | [Producto modular](modularization/README.md) |
| Perfil de Empleado/Obrador solo consulta; ADMIN/PARTNER gestionan | Decisión expresa: nóminas PDF privadas, horarios, jornadas/festivos manuales y vacaciones para ambos roles, misma política RRHH. Migraciones de perfil/equipos aplicadas y bucket privado preparado en el proyecto configurado; código de equipos pendiente de subir/desplegar. Sin prueba con nóminas reales | [Perfil laboral](flows/employee-profile.md) |
| Vacaciones por alta, no por caja | 2,5 días naturales/mes, prorrateo diario por días reales del mes, máximo 30/año; fecha de entrada explícita. No usar `User.createdAt` ni contar Shift | [Cálculo](flows/employee-profile.md#cálculo-de-vacaciones) |
| Festivos trabajados generan descanso adicional | Código local: 1 día por fecha con `worked && holiday`, desde alta y hasta hoy, fuera del tope ordinario de 30; total y previsión incluyen compensación ya generada. Recalcular desde jornadas, no incrementar contadores ni corregir registros automáticamente | [Cálculo y saldo conjunto](flows/employee-profile.md#cálculo-de-vacaciones) |
| Acumular pendientes desde 2026 | Decisión expresa: saldo ordinario y compensatorio pendiente pasa a los años siguientes sin caducidad automática; conservar déficits, descontar periodos activos una sola vez y excluir saldos anteriores a 2026. Separar arrastre devengado de previsto en años futuros. Recalcular del histórico autorizado, sin créditos persistidos ni migración | [Fórmulas y ejemplo](flows/employee-profile.md#cálculo-de-vacaciones) |
| Planificación semanal conjunta, consulta personal | ADMIN/PARTNER ven/mueven bloques de todas las personas y publican semana; empleados ven solo sus horarios publicados, según confirmación expresa. Planificar festivos no genera descanso; confirmar trabajo es POST separado. Dos tablas nuevas y control de revisión/locks | [Calendario](flows/employee-profile.md#calendario-semanal-publicado) |
| Duración visual sin formulario y franja del local | Tiradores Pointer Events/teclado, pasos de 15 minutos y previsualización; soltar edita el borrador, no publica. Vista habitual 06:30–21:30; no recortar registros antiguos fuera de franja ni cambiar contrato API/esquema implícitamente | [Interacción](components/employee-weekly-schedule.md) |
| Solo cuentas activas en calendario y selector | Reutiliza `authVersion >= 0` de `user-access.ts`, no nombres ni nuevo estado laboral. Calendario y GET `/api/empleados` excluyen revocados; publicar/confirmar horario exige acceso activo bajo locks. No borrar históricos; consultas individuales por ID autorizado de gestor se conservan | [Criterio y conservación](flows/employee-profile.md#calendario-semanal-publicado) |
| Mi horario separado de asistencia | Perfil propio o seleccionado por gestor: solo calendario publicado de esa persona, readonly. Jornadas/tablas/formularios en Días trabajados y festivos. `GET horarios?userId=` requiere propiedad o rol gestor; histórico individual de revocados solo para gestores, sin incluirlos en el roster activo | [Panel](components/employee-profile-panel.md), [API](api/employee-profile.md#cuadrante-semanal) |
| Reforzar Auth.js y mantener repositorio público | Parches y controles locales, sesiones de 8 horas, política de altas/reset, origen y auditoría. RRHH nominativo preparado, no activado; confirmar responsables antes de retirar permisos y preparar enrolamiento/recuperación antes de imponer MFA | [Plan y límites](security-hardening.md) |
| Solo Supabase y preservar operativa | No añadir proveedores: Redis retirado y PostgreSQL sobre Prisma existente preparado, predeterminado memory. Migración aislada **aplicada/verificada con autorización** en la base configurada, 44 al día. Cookie de vinculación de passkey opt-in, predeterminado off. No cambiar contraseñas/sesiones/permisos reales; verificar configuración/capacidad de despliegue y navegadores antes de activar | [Activación y reversión](security-hardening.md) |
| Pruebas sin otro proyecto de pago | Cuota gratuita agotada y obrador activo: no pausar/borrar proyectos ni contratar otro. Usuario autoriza PostgreSQL local temporal con Docker existente; 9 pruebas SQL reales pasan, datos/contenedor retirados. Script rechaza destinos remotos y no lee `.env`; no equivale a activar producción | [Comando y evidencia](testing.md#postgresql-local-desechable-sin-coste-de-otro-proyecto) |

Una **pantalla** nueva no equivale a un **módulo comercial** nuevo. Gastos corrientes sigue usando los servicios de pagos existentes; no hay una concesión comercial independiente `gastos`.

## Rutas rápidas por tipo de tarea

| Necesidad | Implementación a revisar | Documentación |
|---|---|---|
| Ubicación de Gastos o Facturas | `src/app/(dashboard)/{admin,socio}/{gastos,facturas}/page.tsx`, `src/components/app-header.tsx` | [Gastos admin](pages/admin-expenses.md), [gastos socio](pages/partner-expenses.md), [cabecera](components/app-header.md) |
| Buscar/registrar/editar/anular un gasto | `src/components/inventory/current-expenses-tracking.tsx`, `src/components/inventory/current-expense-form.tsx`, `src/app/api/pagos/gastos/**`, `src/lib/payments.ts` | [Seguimiento](components/current-expenses-tracking.md), [formulario](components/current-expense-form.md), [API pagos](api/payments.md) |
| Gasto desde turno | `src/app/api/shifts/[shiftId]/gastos/route.ts`, `src/lib/shift-fund.ts` y formulario compartido | [Turnos/fondo](flows/shifts-fund.md), [pagos](flows/payments.md) |
| Autorizar o registrar un pago | `src/components/payments/payments-panel.tsx`, `src/lib/payments.ts`, `src/app/api/pagos/**` | [Pagos](flows/payments.md), [reglas](business-rules.md) |
| Albaranes ausentes al conciliar | `src/app/api/gestoria/facturas/[id]/sugerencias/route.ts`, `src/components/accounting/accounting-reconciliation-panel.tsx`; comparar con `src/app/api/inventario/facturas/albaranes/route.ts` | [Gestoría](flows/accounting.md), [contrato](api/accounting.md) |
| Capturas repetidas por varios socios | `src/lib/accounting-invoice-duplicates.ts`, POST/PATCH de `src/app/api/gestoria/facturas`, `src/components/accounting/accounting-invoice-form.tsx` y `accounting-panel.tsx` en ese mismo directorio | [Flujo](flows/accounting.md#aviso-de-duplicado-antes-de-guardar), [formulario](components/accounting-invoice-form.md) |
| Habilitar/deshabilitar Cupones por instalación | `src/application/customer-capabilities.ts`, `src/application/module-catalog.ts`, `src/core/capabilities`, `src/modules/coupons` | [Capacidades](modularization/commercial-capabilities.md), [desarrollar módulos](modularization/developing-modules.md) |
| Perfil laboral, privacidad y vacaciones | `src/lib/employee-profile.ts`, `src/lib/employee-profile-service.ts`, `src/lib/employee-storage.ts`, `src/components/employees`, `src/app/api/empleados` | [Flujo y activación](flows/employee-profile.md), [API](api/employee-profile.md) |
| Calendario conjunto y festivos publicados | `src/lib/employee-schedule.ts`, `employee-schedule-service.ts`, `src/components/employees/employee-weekly-schedule.tsx`, `src/app/api/empleados/horarios` | [Panel](components/employee-weekly-schedule.md), [reglas y persistencia](flows/employee-profile.md#calendario-semanal-publicado) |

Las llaves y `**` en esta tabla abrevian familias de archivos; no son URLs de la aplicación.

## Detalles que evitan regresiones

### Gastos corrientes

- Se reutiliza `CurrentExpensesTracking` en ambas páginas dedicadas; Facturas ya no lo monta ni consulta su listado.
- La lista usa `GET /api/pagos/gastos` con paginación, búsqueda y mes de devengo; excluye `VOID`. El contrato sin parámetros conserva una respuesta array para consumidores legacy: no unificar formatos sin revisar llamadas.
- Alta extra usa `POST /api/pagos/gastos`; correcciones/anulación, `PATCH`/`DELETE /api/pagos/gastos/[id]`. `DELETE` anula, no borra físicamente.
- No restaurar aprobación de gastos: REGISTERED para nuevos/corregidos, PENDING_AUTHORIZATION/AUTHORIZED históricos tratados como registrados sin reescritura. PATCH autorizar retirado con 410 autenticado. No aplicar el nuevo criterio a anticipos ni eliminar AUTHORIZE globalmente.
- No restaurar pagos de facturas: `createPayment` rechaza toda petición con INVOICE normalizado antes de DB; los GET pagables mantienen `invoices: []` por compatibilidad. Facturas sí conservan conformidad y adjuntos. Fecha/importe/estado de pago anteriores son solo históricos: PATCH documental no debe reiniciarlos ni aceptarlos como nuevos datos; conservar consulta/reversión/conciliación autorizadas de pagos existentes.
- No confundir mostrar el panel a ADMIN/PARTNER con autorizar cualquier operación. El GET exige además REQUEST; las otras operaciones validan funciones, estado, periodo, propiedad y aplicaciones según su contrato.
- Los gastos de turno siguen registrándose desde empleado. Corregirlos puede recalcular el fondo histórico; mover la pantalla no debe cambiar esa regla.

### Conciliación de Gestoría

- Resolución para consultar: proveedor explícito → NIF coincidente → proveedor guardado → único nombre exacto normalizado. Una coincidencia parcial rankeada no basta para resolverlo automáticamente.
- `supplierId` (alias `proveedorId`) permite consultar sin guardar esa selección ni cambiar estado. Un ID desconocido devuelve 400.
- **Sin parámetro**, el GET puede actualizar estado/proveedor bajo las condiciones del handler. No ejecutar esta URL sobre datos reales suponiendo lectura inocua.
- Albaranes disponibles: proveedor resuelto, `invoiceId: null`, fecha descendente y máximo 100; no se ofrecen para captura de tipo `EXPENSE` ni ya vinculada.
- El panel limpia la selección previa, admite nuevas sugerencias de la respuesta, cancela/ignora respuestas antiguas y conserva proveedor al actualizar. Cambiar proveedor borra el motivo de excepción previo.
- La confirmación desde albaranes crea una factura operativa **nueva**, no completa una existente ni la conforma/paga. El vínculo a factura existente es otro flujo.
- La reproducción local no confirma la causa de un caso real: no se inspeccionaron los registros del proveedor comunicado.

### Duplicados de captura

- Con NIF/número comparables, el servidor pausa el guardado con 409 `ACCOUNTING_DUPLICATE` y detalles de las coincidencias. No basta con devolver una alerta después de crear otra copia.
- `confirmedDuplicateIds` confirma solo coincidencias ya revisadas. Si aparece otra, vuelve a avisar; el formulario invalida el aviso al cambiar datos y Enter no confirma.
- Identidad de cotejo: NIF persistido normalizado + referencia sin separadores, sin limitar por año/entidad/socio/importe. Usa índice de NIF y comparación de números en aplicación. No recalcula NIF legacy no normalizados por escrituras externas.
- Bloqueo asesor por identidad y `ReadCommitted` coordinan POST/PATCH; no son una restricción de base para otros escritores. Sin NIF/número, guardar sigue siendo posible pero no se pueden descartar duplicados.
- El listado presenta alertas persistidas: no es una auditoría global del histórico ni una orden de borrar/fusionar. Una factura operativa coincidente por sí sola mantiene un aviso informativo, no el conflicto de captura duplicada.

## Verificar y entregar sin perder contexto

Última entrega local, rectificaciones del fondo: **1.719 pruebas en 180 archivos**, TypeScript, ESLint, Prisma y build correctos (31-12-2026). DB local inoperante/Storage vacío; concurrencia y ciclo de incorporación simulados, sin SQL concurrente real. `20261231030000_add_fund_addition_corrections` **aplicada/verificada con autorización posterior**: 47 completas, 0 pendientes/fallidas, checksums correctos; nueva tabla privada/checks/FKs/índices y esquema anterior comprobados por ambas conexiones, `LIMIT 0` sin filas financieras. Sin cuentas/aportaciones reales consultadas o modificadas, sin commit/push/despliegue. No editar SQL aplicado; coordinar despliegue antes de registrar correcciones. El código previo de personas compartidas ya está en `0405f75`, subido a `origin/juan`; la evidencia siguiente describe la operación anterior. [Pruebas](testing.md#rectificaciones-de-aportaciones-al-fondo).

Pruebas representativas:

- [Composición de páginas](../src/app/(dashboard)/__tests__/module-pages.test.tsx), [navegación](../src/components/__tests__/app-header.test.tsx) y [proxy](../src/test/proxy.test.ts).
- [Seguimiento de gastos](../src/components/inventory/__tests__/current-expenses-tracking.test.tsx) y [reglas de pagos](../src/lib/__tests__/payments.test.ts).
- [Endpoint de sugerencias](../src/app/api/gestoria/facturas/[id]/sugerencias/__tests__/route.test.ts), [panel de conciliación](../src/components/accounting/__tests__/accounting-reconciliation-panel.test.tsx) y [reglas de conciliación](../src/lib/__tests__/accounting-reconciliation.test.ts).
- [Alta de captura](../src/app/api/gestoria/facturas/__tests__/route.test.ts), [edición](../src/app/api/gestoria/facturas/[id]/__tests__/route.test.ts), [panel](../src/components/accounting/__tests__/accounting-panel.test.tsx) y [formulario](../src/components/accounting/__tests__/accounting-invoice-form.test.tsx): duplicados, confirmación y dos altas coordinadas con bloqueo simulado.
- [Verificación modular](modularization/verification.md) para capacidades, contratos y consumidor independiente.

Última suite habitual tras incorporar personas compartidas: **1.645 pruebas en 176 archivos**, TypeScript, ESLint, validación Prisma y build correctos (31-12-2026), sin servicios reales ni despliegue; concurrencia con locks simulados, no SQL. `20261231020000_add_shared_employee_teams` **aplicada/verificada con autorización posterior**: 46 completas, 0 pendientes/fallidas, checksums correctos; array no nulo/default vacío/CHECK, preservación de esquema/RLS/permisos y SELECT `LIMIT 0` comprobados por ambas conexiones sin filas laborales. Cliente regenerado, sin cuentas reales consultadas/configuradas ni commit/push/despliegue nuevo. No editar SQL aplicado. El código anterior de Obrador se publicó en `16d04d9` a `origin/juan`, sin verificación de despliegue; sus notas previas de «local» describen la operación inicial. La fase de seguridad pasó además **9 pruebas SQL reales** en PostgreSQL 17.12 local desechable (30-12-2026); no equivalen a probar concurrencia de las nuevas pertenencias. Sin cambios de variables remotas ni responsables RRHH. No ejecutar suite mientras el build regenera Prisma; preferir suite UI sin carga Docker simultánea. Sin prueba HTTP/navegadores ni carga del Supabase operativo. GET de descarga de nómina escribe auditoría. [Comandos y límites](testing.md).

Al finalizar una tarea:

1. Enumerar alcance real y ficheros relevantes; indicar qué decisión se conserva o cambia.
2. Actualizar página/componente/flujo/API según corresponda, sin copiar reglas extensas entre documentos.
3. Registrar pruebas ejecutadas y exclusiones; no equiparar tests simulados con SQL concurrente, navegador o producción.
4. Indicar cualquier pendiente de datos/despliegue. No presentar cambios locales como desplegados ni hacer commit/push sin petición.

No ejecutar seeds, migraciones, reparaciones ni informes sobre datos reales para completar contexto; no copiar `.env`, credenciales o documentos fiscales a fixtures/documentación. Ver [desarrollo seguro](development.md).
