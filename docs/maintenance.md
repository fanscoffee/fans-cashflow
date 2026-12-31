# Mantenimiento, evidencia y límites

## Estado reciente

**Validar facturas desde detalle (31-12-2026, código local):** por petición expresa, se añade InvoiceValidation dentro de InvoicesPanel para DRAFT/IN_REVIEW/ISSUE, incluidas facturas vinculadas. No se requiere editar/desvincular. GET detalle calcula AUTHORIZE/REGISTER por entidad, entrega permisos y versión con respuesta privada sin caché; UI exige gestor y permiso de validación. Si falta original permite subida separada PDF/JPG/PNG >0 y ≤6 MiB por el endpoint existente, sin OCR ni alta documental nueva. Guardar adjunto no valida; después exige revisión explícita y confirmación con referencia/total/aviso de no pago.

PATCH conformar conserva permisos/periodo/adjunto/distribución de importes, añade rol ADMIN/PARTNER, Decimal y control optimista por estado/updatedAt. La versión enviada desde detalle es obligatoria en esa UI, opcional en API para compatibilidad con alta/formulario; se compara también la versión leída antes del update. Conflicto devuelve **409 INVOICE_CHANGED**; UI obliga recargar/revisar de nuevo. Guarda validador/fecha reales y auditoría antes/después en la misma transacción; no corrige metadatos de conformidades anteriores. Totales fiscales, líneas, albaranes, captura, pagos históricos y bloqueo de nuevos pagos de factura se conservan; no se limpian alertas automáticamente. Se muestran errores en detalle y se evita repetir escrituras; si el archivo se guardó pero validar falla no se vuelve a subir automáticamente.

**Verificación final aislada:** **1.506 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build de producción correctos. Regresiones cubren gestor/función por entidad, estados, revisión/cancelación, adjunto ausente/subida fallida, MIME real/tamaño/permisos, retención conservada, periodo cerrado, conflicto de versión/recarga, atribución/auditoría, fallo de auditoría e historial. Multipart de adjuntos probado en entorno Node con parser real y Prisma/Storage simulados: la prueba inicial en jsdom detectó incompatibilidad entre clases File del DOM/Node, corregida en el entorno de test, sin relajar el servidor. Suite final posterior al build; informe privado `invoice-validation-vitest.json` en temporal OpenCode. Changelog y docs oficiales de Storage revisados para reutilizar la subida existente; sin nuevas dependencias/proveedores.

Contraste documental conjunto con el cambio anterior: 22 Markdown, 526 enlaces locales/anclas sin errores; `git diff --check` correcto.

**Límites:** sin consultas/subidas/validaciones de facturas reales, SQL concurrente, comprobación del bucket remoto, navegador/E2E, migración, seeds o cambios de variables. No commit/push/despliegue; trabajo anterior sin confirmar conservado. [Flujo](flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura), [componente](components/invoice-validation.md), [pruebas](testing.md#validación-documental-desde-el-detalle).

**Registro de pagos de facturas retirado (31-12-2026, código local):** el usuario aclara que quiere eliminar la posibilidad de registrar pagos de facturas, no solo su aprobación. Se retiran del panel/contador/documentos pagables y se bloquea POST con **410 INVOICE_PAYMENTS_REMOVED** antes de DB si cualquier aplicación es INVOICE/FACTURA, también en pagos mixtos. Clave `invoices: []` conservada para clientes anteriores, sin consultar facturas en esos listados. Gastos sin aprobación y anticipos con autorización/segregación mantienen sus reglas.

Se retiran Fecha pago/Importe pagado del formulario y fecha de pago del OCR. Alta/edición rechazan valores nuevos de pago; defaults antiguos vacíos/cero/null tolerados sin registrarlos. Alta deja fecha/importe nulos y editar omite fecha/importe/estado para no reiniciar históricos. Forma de pago se conserva como metadato documental. Lista sin columna Pago, detalle con datos históricos de pago solo consulta cuando existen. Documentos, conformidad, líneas, albaranes, adjuntos y vínculos de Gestoría intactos. Se mantienen consultas/anulación compensada/conciliación de pagos anteriores, incluidas aplicaciones mixtas, y el bloqueo de borrado de facturas con pagos. P1c retirado como `null` en indicadores y nuevos cierres, no cero deuda; métricas de cierres previos y totales históricos sin reescritura.

**Verificación:** **1.467 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build de producción correctos, con URLs de DB locales inoperantes y configuración Storage vacía. Regresiones del servicio/API/UI cubren aliases, bloqueo mixto sin escrituras, historial, importes/fecha por POST/PATCH, edición sin reset financiero, P1c nulo en cierre y gastos/anticipos. Pruebas iniciales detectaron el campo heredado `paymentDate` del borrador OCR y expectativas UI antiguas; corregidos y suite completa posterior al build correcta. Informe privado `invoice-payments-removal-vitest.json` en temporal de OpenCode, fuera de Git. Aviso no bloqueante de Vite sobre futura configuración native ya existente; no se actualizan dependencias.

Contraste documental: 19 Markdown modificados, 433 enlaces locales/anclas comprobados sin errores; `git diff --check` correcto.

**Límites:** sin cambios de esquema/migración/variables, sin seeds, consultas ni mutaciones reales, sin navegador/E2E, SQL concurrente ni despliegue. Auth.js/seguridad y dependencias sin cambios. No commit/push; publicar UI y servidor sigue pendiente. [Alcance](flows/payments.md#pagos-de-facturas-retirados), [pruebas](testing.md#registro-de-pagos-de-facturas-retirado).

**Aplicación autorizada de la migración de autenticación (30-12-2026):** el usuario pide repetir la prueba, aplicar migración y hacer commit, reservándose el despliegue de producción. Nueva prueba local: **9 SQL aprobadas**, base temporal retirada. Preflight remoto de solo lectura verifica identidad coincidente entre runtime/CLI/Storage, base primaria, 43 migraciones completadas, 0 fallidas, checksums correctos y única pendiente `20261230010000_add_authentication_rate_limits`; tabla destino ausente. No se leen usuarios, nóminas ni registros operativos.

El CLI nativo macOS rechaza la CA antes de aplicar cambios. Se usa Prisma **7.10.0** en Linux temporal con Node 22, CA oficial y `sslmode=require`/validación estricta, sin relajar TLS, editar `.env` o configurar SSL remoto. Una prueba de bind mounts locales queda bloqueada y se descarta; se confirma que no dejó contenedores ni migraciones parciales. Se copian únicamente esquema/migraciones versionadas y CA pública al runner temporal, sin `.env` ni seeds. CLI aplica **solo** la migración esperada y termina correctamente; contenedor e imágenes temporales de runner retirados. No se suben imágenes ni se instala otro proveedor.

Postflight runtime y CLI: **44 completadas, 0 pendientes/fallidas y 0 diferencias de checksum**. Nueva tabla con RLS, cero políticas y cero permisos PUBLIC/anon/authenticated; permisos servidor comprobados, tres constraints validados y dos índices. Ambas conexiones ejecutan SELECT de columnas con `LIMIT 0`, sin leer filas. Los endpoints de comprobación se validan con TLS/CA oficial; no se certifica configuración SSL general ni comportamiento del despliegue remoto. Solo DDL e historial Prisma; sin DML de negocio ni contadores de prueba persistidos en Supabase. Conservar checksum del SQL aplicado, incluso su comentario inicial de preparación.

Verificación final aislada después de generar Prisma: **1.455 pruebas aprobadas en 170 archivos**, TypeScript, ESLint, Prisma y build correctos; audit completo/producción sin avisos. Nuevos reportes privados `security-auth-release-*`, preflight/postflight y logs CLI, sin incluir credenciales o referencias de proyecto en documentación. Backend continúa memory, vinculación off y RRHH sin cambios; no se alteran cuentas, claves, sesiones ni variables remotas. **No se ha hecho push ni desplegado**: publicar código compatible y activar controles son tareas separadas. [Evidencia](testing.md#aplicación-autorizada-del-contador-en-supabase), [publicación](security-hardening.md#publicación-del-código-separada-de-activar-controles).

Contraste final: 12 Markdown modificados, 384 enlaces locales/anclas sin errores, `git diff --check` correcto y sin contenedores/imágenes de los runners temporales pendientes. Se conservan cambios previos y no se modifica el checksum del SQL aplicado.

**Prueba PostgreSQL real sin tercer proyecto (30-12-2026, autorizada):** el usuario alcanza cuota gratuita Supabase y elige entorno local, sin pausar/borrar el obrador ni contratar. Se detecta Docker Desktop existente y se arranca, sin instalar programas; se crea únicamente PostgreSQL 17.12 oficial en contenedor local con puerto 127.0.0.1, recursos acotados, base vacía y datos tmpfs. No se lee `.env` ni se conecta a destinos remotos. Nuevo comando `pnpm test:postgres:local` reproduce la prueba y retira su contenedor/red; suite separada con guardas de host/nombre/base vacía. Solo se ensaya la migración del contador, no el historial/seed de negocio.

Primer pase detecta un fallo real de precisión al reiniciar ventana: TIMESTAMPTZ(3) podía redondear hacia arriba y CEIL devolver un segundo extra, rechazado por el validador. Corregido truncando deadline a milisegundos antes de persistir; regresión del SQL. Después, **9 pruebas SQL reales aprobadas en dos ejecuciones**: Prisma, migración/checks/index, RLS/grants/denegaciones a roles sintéticos, ventana/caducidad, 32 peticiones concurrentes de dos pools, limpieza acotada, SKIP LOCKED y timeout. Contenedores/redes retirados y datos temporales descartados.

Verificación final de aplicación: **1.455 pruebas aprobadas en 170 archivos**, TypeScript, ESLint, Prisma y build correctos. Un pase paralelo a Docker falló por foco en test UI contable existente; repetición completa secuencial satisfactoria sin tocarlo. Sin prueba del Supabase remoto/pooler/capacidad ni navegadores; el usuario informó 17.6 y local se probó con 17.12. **Migración aún sin aplicar en Supabase**, controles opcionales apagados, sin cambios de contraseñas/cuentas/sesiones/permisos reales ni variables remotas, commit/push/despliegue. [Reproducción/evidencia](testing.md#postgresql-local-desechable-sin-coste-de-otro-proyecto), [activación](security-hardening.md).

**Continuidad segura sin proveedores nuevos (30-12-2026, código local):** por petición expresa, solo Supabase existente y sin comprometer la operativa. Redis preparado en `8907bb2`, nunca activado en esta conversación, se retira del código; no se añade ninguna dependencia/servicio/clave. Se prepara backend PostgreSQL mediante la conexión Prisma existente, manteniendo **memory por defecto**. Nueva migración aditiva `20261230010000_add_authentication_rate_limits`, generada por diff de datamodels sin conexión y completada con checks/RLS/revocación de grants: **preparada, no aplicada**. Únicamente una tabla/index aislados, sin FKs ni DML sobre cuentas, claves, nóminas o negocio. Las 43 migraciones verificadas anteriormente siguen siendo una instantánea histórica, no una nueva consulta del estado remoto.

Upsert atómico con reloj de base, contador saturado y limpieza indexada de hasta 100 expiradas con SKIP LOCKED; timeouts de pool/lock/sentencia/transacción acotados, sin cron ni extensiones. Backend explícito falla cerrado, nunca contacta Redis ni degrada silenciosamente. Login denegado por dirección no crea contador por email ni consulta usuarios. El modo predeterminado no importa/consulta el backend PostgreSQL; desplegar sin activarlo no exige la nueva tabla.

Vinculación del navegador en passkeys opt-in, **off por defecto**: cookie HttpOnly host-only/SameSite Strict/Secure en producción, token aleatorio, MAC del challenge con el secreto actual, verificación en verify/canje y dentro del proveedor Auth.js. Sin cambiar esquema de desafíos, credenciales registradas, sesiones ni MFA; email de opciones normalizado y respuesta satisfactoria sin caché. Primer pase detectó que SimpleWebAuthn recodifica strings como UTF-8: se pasa el challenge en bytes y la credencial sintética valida contra la biblioteca real. No se retira el flujo sin email ni se fuerzan credenciales descubribles.

Evidencia final: **1.455 pruebas aprobadas en 170 archivos, 0 fallos/pendientes**; TypeScript, ESLint, Prisma y build de producción correctos; audit completo/producción sin avisos. Servicios reales aislados. Contratos SQL y transacciones simulados; **no hay PostgreSQL local disponible ni Docker operativo, sin consulta/migración/concurrencia PostgreSQL reales ni validación de RLS remota**. La comprobación de SQL real y navegadores sigue pendiente y bloquea la activación recomendada. No se ejecutan migraciones, seeds, operaciones sobre datos reales, cambios de entorno ni despliegue; sin commit/push de esta fase. RRHH, reautenticación sensible, MFA, invitaciones/recuperación y obligaciones organizativas siguen pendientes. [Plan de activación y reversión](security-hardening.md), [pruebas](testing.md#continuidad-sin-servicios-nuevos).

Contraste documental: 12 Markdown modificados, 373 enlaces locales/anclas comprobados sin errores y `git diff --check` correcto. Estado local, no evidencia de producción.

**Refuerzo de seguridad por fases (30-12-2026, verificación local):** decisión expresa de conservar Auth.js y repositorio público, preparar responsables RRHH nominativos sin retirar acceso hasta confirmarlos y no imponer MFA sin enrolamiento/recuperación. Next/config 16.5.3, sharp 0.35.6 y transitivas actualizados con lockfile; audit completo y producción pasan de los avisos de la revisión a **0 en todas las severidades** en esta instantánea. Los avisos no equivalen a exploits probados ni el resultado a ausencia de vulnerabilidades.

Altas/reset comparten política de 15 caracteres útiles, Unicode y máximo bcrypt de 72 bytes, con rechazo local de patrones básicos; no se bloquean claves existentes ni se consulta una base global de claves filtradas. Sesiones nuevas acotadas a 8 horas desde login; las anteriores reciben transición al renovar cookie, sin permitir renovaciones perpetuamente exentas. Origin/cross-site comprobados en `withAuth` y POST públicos propios de passkeys; compatibles con clientes sin Origin, sin sustituir CSRF/SameSite de Auth.js. Alta y reset auditan en la misma transacción; descarga de nómina audita actor/empleado/documento antes de enviar y falla cerrado si no puede hacerlo. No prueba que el destinatario abrió/guardó el PDF; este GET ahora **escribe auditoría**.

RRHH restringido preparado con IDs servidor y filtrado de metadatos en consulta, sin cambiar permisos de horarios/jornadas; **predeterminado legacy**, acceso actual intacto hasta confirmar responsables. Backend Redis REST opcional con contador/TTL atómicos y denegación ante fallo; **predeterminado memoria**, sin servicio provisionado ni backend externo activado. Dependabot y workflow de audit preparados con permisos de lectura, SHAs fijados y sin scripts de instalación/secretos; sin ejecución remota comprobada. [Plan, activación y checklist organizativa](security-hardening.md).

Evidencia: **1.433 pruebas aprobadas en 168 archivos, 0 fallos/pendientes**, TypeScript, ESLint, validación Prisma y build de producción correctos con servicios reales aislados. Suite después del build; Redis/Storage y transacciones simulados, no SQL concurrente ni rollback real. Audit completo y `--prod`: 0 avisos. No se ejecutaron migraciones, seeds, consultas/mutaciones reales, ataques, E2E/navegador ni despliegue; no se modificaron paneles de Vercel/Supabase/GitHub. MFA obligatorio, reautenticación sensible, invitaciones/recuperación, privacidad de opciones/canje de passkeys, límites distribuidos, responsables definitivos, retención y validación jurídica siguen pendientes. Informe de revisión detallado permanece fuera del repositorio público. [Pruebas y límites](testing.md#refuerzo-de-seguridad-por-fases).

Validación documental de esta entrega: 15 Markdown modificados, 380 enlaces locales comprobados sin errores; YAML de workflow/Dependabot parseados y `git diff --check` correcto. Validación estática local, no una ejecución de GitHub Actions.

**Aplicación autorizada del estado Registrado (30-12-2026):** tras subir `cf0f801`, el usuario solicita aplicar la migración. Preflight de solo lectura sobre catálogo e historial Prisma: 42 aplicadas, única pendiente `20261230000000_register_current_expenses_without_authorization`, sin fallidas, huérfanas ni diferencias de checksum. `pnpm exec prisma migrate deploy` aplica únicamente su `ALTER TYPE ... ADD VALUE 'REGISTRADO'`.

Verificación posterior: **43 migraciones completadas, 0 pendientes y 0 diferencias de checksum**; `prisma migrate status` al día. Cast de `REGISTRADO` al enum correcto y consulta en la conexión runtime `SELECT id, status FROM CurrentExpense WHERE status = ... LIMIT 0` satisfactoria, en transacción de solo lectura y sin leer filas de gastos. `prisma generate` correcto. No se ejecutan seeds ni UPDATE/DELETE de gastos, aprobaciones o auditorías; solo DDL e historial de migraciones. No se verifica despliegue ni flujo HTTP real en Vercel. Otros entornos deben migrarse por separado.

**Gastos corrientes sin autorización (30-12-2026, código versionado en `cf0f801`):** por petición expresa, altas y ediciones quedan REGISTERED, sin aprobación/rechazo, matriz por importe ni autorización de dirección para OTR. UI de seguimiento/formulario/turnos/historial muestra «Registrado» también para antiguos PENDING_AUTHORIZATION/AUTHORIZED. Pagos retira cola/botones de autorización y ofrece registrados con acreedor/saldo; el endpoint antiguo da 410 autenticado, sin consultar ni escribir gastos. Dashboard mantiene `pendingExpenses: []` por compatibilidad.

El servidor permite pagar gastos registrados o antiguos pendientes/autorizados sin bloqueo por aprobador histórico. Parciales y reversión con saldo pendiente dejan REGISTERED; pago completo PAID. No se crean pagos al registrar un gasto ni se altera la fórmula del fondo de turno. Se mantienen REQUEST/EXECUTE, propiedad, periodos, versión, bloqueo de edición/anulación con aplicaciones, Decimal/pendiente, límites de medio, caja chica, saldo efectivo y locks. Facturas/anticipos conservan conformidad/autorización/segregación. Rechazos/borradores/anulados/cerrados no se vuelven pagables automáticamente; auditorías/metadatos históricos se conservan hasta una modificación explícita y auditada.

[Migración aditiva](../prisma/migrations/20261230000000_register_current_expenses_without_authorization/migration.sql): añade solo `REGISTRADO` al enum compartido, sin UPDATE/DELETE, eliminar valores, cambiar defaults ni RLS/grants. Inicialmente preparada sin aplicar durante la implementación; posteriormente aplicada y verificada con autorización, según evidencia anterior. No se consultaron ni modificaron gastos reales. Exportación operativa incluye registros nuevos y antiguos pendientes sin exigir aprobación.

Evidencia local: **1.391 pruebas aprobadas en 164 archivos, 0 fallos/pendientes**; TypeScript, ESLint, validación Prisma y build de producción correctos, con servicios reales aislados. Pruebas reemplazan el contrato antiguo de aprobación por registro/pago directo, 410 sin escrituras, compatibilidad de estados, permisos, no sobrepago, controles ajenos intactos y regresiones UI/exportación. Sin SQL concurrente, aplicación SQL real, E2E/navegador ni despliegue. [Flujo y activación](flows/payments.md).

**Acumulación laboral desde 2026 (30-12-2026, código local):** el usuario confirma acumular vacaciones y descanso por festivos pendientes desde 2026 para los años siguientes; no calcular saldos anteriores. El balance incorpora `carryover` y `carryoverAnnual`, descuenta vacaciones activas históricas una sola vez y conserva déficits. No caduca automáticamente ni aplica el tope de 30 nuevos días al acumulado. Para años futuros separa devengo actual de previsión, sin anticipar festivos.

El servicio lee únicamente el histórico del perfil autorizado desde 2026 hasta el año consultado y devuelve listas/nóminas del año seleccionado. Correcciones de jornadas o anulaciones recalculan el saldo, sin contadores persistidos ni proceso anual. UI con «Acumuladas de años anteriores» y aviso de dependencia del histórico registrado. Sustituye la regla anterior sin arrastre; no altera asistencias, permisos, esquema ni datos reales. Las mejoras anteriores de calendario/selector están conservadas en `920de6d`; sin verificar despliegue.

Verificación: **1.357 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; 13 casos nuevos de arrastre ordinario/compensatorio, varios años, alta parcial, cruce de año, déficits, reservas, previsiones, correcciones, consulta acotada y desglose UI. TypeScript, ESLint y build de producción correctos; suite definitiva tras el build, con servicios reales aislados. Sin migraciones, consultas/mutaciones reales, navegador/E2E, SQL concurrente ni verificación en producción. [Fórmulas](flows/employee-profile.md#cálculo-de-vacaciones).

**Selector de Perfiles y nóminas solo activo (29-12-2026, código local):** el filtro anterior estaba limitado al calendario; por nueva indicación se aplica también a GET `/api/empleados`, usando rol EMPLOYEE y `authVersion >= FIRST_ACTIVE_AUTH_VERSION`. El desplegable deja de ofrecer cuentas revocadas y muestra «No hay empleados activos.» cuando corresponde. No hay reglas por nombre ni se añade un selector de archivo.

Se conservan perfiles/nóminas/jornadas/bloques y las consultas individuales por ID autorizadas de gestores; ocultar una cuenta no borra su historial ni cambia permisos de descarga. No se consultó/modificó la cuenta real indicada. Se actualiza la decisión anterior que mantenía los inactivos en el directorio.

Verificación: **1.344 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; tres regresiones nuevas de filtrado activo/reactivado, directorio vacío y UI sin perfil/selector cuando no hay activos, además de aserciones de consulta para ADMIN/SOCIO. TypeScript, ESLint y build de producción correctos. Servicios reales aislados; sin esquema/migraciones, navegador/E2E ni despliegue. Se conservan todos los cambios locales previos.

**Mi horario individual sin interfaz de jornadas (29-12-2026, código local):** se reprodujo por código que el perfil de gestión solo mostraba la versión antigua: calendario condicionado a `!manage` y contenedor compartido con asistencia. Se separó Mi horario como calendario publicado readonly del `userId` del perfil, tanto empleado como gestor. Días trabajados y festivos conserva tablas, cómputos y formularios; no se borran jornadas ni se importan textos al plan.

GET semanal añade `userId?` validado: propiedad EMPLOYEE o gestor, con filtros de identidad/bloques/ausencias en servidor. Otro ID de empleado da 403; seleccionado inexistente da 404. El gestor puede leer bloques históricos de la persona inactiva seleccionada; el roster conjunto sigue excluyéndola y las escrituras exigen actividad. UI aborta al cambiar persona, fuerza consulta sin controles y muestra semana personal vacía de forma explícita. Los cambios en borrador no aparecen hasta publicar.

Verificación: **1.341 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; 17 regresiones nuevas de selección/propiedad, filtros/consulta histórica, separación de pestañas para empleado/gestor, modo readonly y respuestas obsoletas. TypeScript, ESLint y build de producción correctos; suite después de regenerar Prisma. No se consultaron/modificaron datos reales ni se ejecutaron migraciones, navegador/E2E o despliegue. Se conservan las mejoras locales previas de redimensionado/inactivos. [Flujo](flows/employee-profile.md#calendario-semanal-publicado).

**Excluir cuentas inactivas del cuadrante (29-12-2026, código local):** se identificó que el roster solo filtraba rol EMPLOYEE, omitiendo el criterio existente de acceso (`authVersion < 0` = revocado). La lectura ahora filtra empleados, bloques y vacaciones por rol/acceso activo, también para gestores, sin reglas por nombre. No se consultó ni modificó la cuenta real comunicada por el usuario.

PUT rechaza cuentas inactivas enviadas por formularios antiguos/manipulados y sustituye solo bloques de cuentas activas, conservando los históricos ocultos. POST de festivo también exige acceso vigente. Locks laborales y `FOR SHARE` sobre User, ordenados y previos a comprobar estado, coordinan con la revocación/reactivación administrativa; no cambian autenticación ni eliminan perfiles/nóminas/jornadas. Directorio de Perfiles y nóminas conserva consulta administrativa del historial.

Verificación final: **1.324 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; seis regresiones nuevas de filtros, rechazo de asignación/confirmación inactiva, locks de cuenta, preservación de bloques ocultos y filtro compatible con reactivación. TypeScript, ESLint y build de producción correctos; sin migraciones ni servicios/datos reales. Un primer pase paralelo al build encontró un import transitoriamente ausente mientras `prisma generate` reemplazaba el cliente; la suite completa se repitió después de la generación con resultado correcto. Las pruebas de consultas/locks son simuladas, no certifican concurrencia PostgreSQL ni despliegue. Se preservan los cambios locales previos de redimensionado.

**Redimensionado directo y franja del local (29-12-2026, código local):** tiradores superior/inferior ajustan entrada/salida sin formulario, con previsualización de horas, cobertura y totales, Pointer Events/captura, pasos de 15 minutos y alternativa por teclado. Soltar modifica solo el borrador; Escape, cancelación o pérdida de captura revierten el gesto. Límites evitan cruzar el otro borde o turnos de la misma persona. El formulario sin modificar se cierra al iniciar ajuste directo; si tiene cambios exige confirmar descarte.

Vista habitual **06:30–21:30**, sin reajuste manual de selectores; nuevos bloques/movimientos y formulario usan esa franja. Los registros históricos fuera de franja se conservan y muestran completos con aviso, sin escritura automática. No cambian contrato API, autorización, asistencia, publicación ni esquema; no se aplican migraciones ni se consultan/modifican datos reales.

Verificación: **1.318 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; 14 regresiones nuevas de redimensionado, bordes, vecinos, registros antiguos, puntero/teclado/cancelación, previsualización y publicación posterior, conservación de formulario y controles solo para gestores. TypeScript, ESLint y build de producción correctos; servicios reales aislados. Pointer Events/captura simulados en jsdom: no demuestra arrastre nativo ni táctil en navegador real. Sin commit/push/despliegue de esta mejora. [Interacción](components/employee-weekly-schedule.md).

**Calendario semanal y confirmación de festivos (29-12-2026, código local):** Equipo abre calendario lunes–domingo para ADMIN/PARTNER, con paleta de empleados, bloques movibles/editables, turnos partidos, horas/cobertura exacta, vacaciones/conflictos y festivos de la semana. Edición local hasta publicar; revisión/lock semanal más locks ordenados por empleado y auditoría antes/después. GET filtra bloques/identidad/ausencias de EMPLOYEE en servidor: solo ve su horario publicado. Publicar no acredita asistencia. POST independiente confirma festivos pasados, preserva datos de jornadas y es idempotente; acceso rápido equivalente en perfil y aviso para festivos no confirmados.

Migración `20261229000000_add_employee_weekly_schedules` generada por diff de datamodels sin conexión, con checks de lunes/revisión/horas, RLS/grants y transacción acotada. **Aplicada con autorización expresa** tras preflight: misma base configurada, única pendiente, checksums anteriores coincidentes y tablas destino ausentes. `prisma migrate deploy` correcto; catálogo verifica migración finalizada, ambas tablas con RLS, cero políticas/grants cliente y cuatro CHECK. Conexión runtime hizo SELECT `LIMIT 0` en ambas, sin leer filas laborales. No se crearon semanas ni empleados de ejemplo. Otros destinos deben aplicar antes de desplegar: la gestión de alta también protege bloques anteriores. Falta subir/desplegar código.

**Corrección real autorizada, separada de pruebas:** a petición del usuario se revisaron solo los festivos de la empleada indicada. Había seis jornadas de 2026 con festivo sí/trabajado no. Tras confirmación expresa se marcaron trabajadas bajo el lock de empleado, comprobando alta/ausencia de vacaciones y estado previo. Se conservaron horario/notas/otros campos; se actualizaron versiones y se crearon seis `AuditEvent` sin suplantar actor de sesión (`actorId=null`, motivo de mantenimiento autorizado). Lectura posterior confirmó seis jornadas trabajado+festivo, que aportan seis días extra. No se abrieron ni subieron nóminas ni se copiaron datos personales a fixtures.

Verificación local: **1.304 pruebas aprobadas en 163 archivos, 0 fallos/pendientes**; 51 regresiones nuevas de semanas/fechas/solapes/cobertura, publicación/revisión, filtros de propiedad y roles, confirmación sin duplicados, preservación de datos y UI/arrastre simulado/errores/recarga. TypeScript, ESLint, validación Prisma y **build de producción** correctos, con URLs de base no operativas y Storage vacío. La suite no acredita SQL/RLS remoto; la verificación de catálogo anterior es independiente y no demuestra flujo HTTP, concurrencia real, navegador/arrastre táctil ni despliegue del calendario. [Flujo](flows/employee-profile.md#calendario-semanal-publicado).

**Descanso por festivos trabajados (29-12-2026, código local):** el balance suma 1 día por jornada con `worked && holiday`, dentro del año consultado y desde el alta hasta hoy, adicional al máximo ordinario de 30. API/UI desglosan vacaciones ordinarias y compensación; totales/disponibles/previsión incluyen solo festivos ya trabajados. Consumo mediante los periodos registrados en Vacaciones, sin bolsa separada. Inicialmente sin arrastre, decisión sustituida el 30-12-2026 por la acumulación desde 2026 descrita arriba. Se recalcula desde las jornadas, por fecha única: guardar otra vez no duplica y corregir las marcas revierte la aportación.

Verificación: **1.253 pruebas aprobadas en 159 archivos, 0 fallos/pendientes**; 13 casos nuevos de límites/fechas/desglose, corrección sin duplicados, servicio con Prisma simulado y recarga UI tras guardar asistencia. TypeScript y ESLint correctos. Servicios aislados; no se consultaron/cambiaron datos reales ni se ejecutaron migraciones, build, navegador real o despliegue. No se marcaron automáticamente como trabajados los festivos existentes. Código principal: `employee-profile.ts`, `employee-profile-service.ts`, `employee-profile-panel.tsx`; [reglas y flujo](flows/employee-profile.md).

**Depósito de nóminas activado (29-12-2026, autorización expresa):** tras el aviso genérico de privacidad se comprobó con el SDK que la clave servidor ya estaba configurada y el error real era `Bucket not found`. Se creó únicamente `employee-documents`, privado, MIME `application/pdf` y máximo 6291456 bytes. No se tocaron otros depósitos ni se abrieron/subieron nóminas.

Verificación real de metadatos: `getBucket` correcto y catálogo coincidente; `storage.objects` con RLS habilitado y cero políticas. No se añadieron permisos públicos. Se actualizaron los estados documentales; sin cambios de código de aplicación, sin nueva ejecución Vitest ni prueba de sesión HTTP o PDF real.

**Migración laboral aplicada (28-12-2026, petición expresa):** preflight en la base Supabase configurada confirmó únicamente `20261228000000_add_employee_profiles` pendiente y ausencia de sus tablas. Se añadió transacción SQL con `lock_timeout` 5 s/`statement_timeout` 60 s antes de su primera aplicación. `prisma migrate deploy` terminó correctamente; `migrate status` indica esquema al día y cliente regenerado.

Verificación acotada real: registro de migración finalizado, cuatro tablas con RLS activo y sin SELECT `anon`/`authenticated` ni políticas cliente; SELECT runtime `LIMIT 0` correcto en las cuatro, sin leer filas laborales. No se alteraron registros existentes ni se introdujeron empleados/nóminas de ejemplo. Se comprobó que URL runtime/migración y Storage corresponden al mismo proyecto sin registrar credenciales. Bucket `employee-documents` inexistente y `SUPABASE_SERVICE_ROLE_KEY` ausente en el entorno local: **subida de nóminas pendiente de configurar Storage**. [Instrucciones](flows/employee-profile.md#empezar-a-publicar-nóminas).

Inspección de metadatos de `storage.objects`: cero políticas existentes; sin lectura de objetos ni nóminas. Guía de publicación añadida (bucket privado, credencial solo servidor, PDF individual y asignación desde Equipo). Enlaces/anclas documentales y `git diff --check` correctos.

**Perfil laboral y Equipo (28-12-2026):** tres páginas nuevas (`/empleado/perfil`, `/admin/equipo`, `/socio/equipo`), cuatro Route Handlers y cuatro modelos. Decisiones confirmadas: empleado solo consulta; ADMIN/PARTNER gestionan nóminas/horarios/jornadas/festivos/vacaciones; fecha de entrada explícita; 2,5 días naturales por mes de alta con prorrateo diario sobre los días reales del mes, máximo 30/año. Los turnos de caja no acreditan asistencia. No se crean solicitudes, salarios calculados ni pagos.

**Preparación inicial (anterior a la aplicación):** migración `20261228000000_add_employee_profiles` preparada por diff local de esquemas y revisada con checks, RLS/grants; cliente generado y esquema validado, inicialmente sin aplicar a base real. La aplicación y verificación posterior figuran arriba. Depósito privado independiente `employee-documents` todavía sin crear/verificar. Nóminas solo por API autenticada sin URLs compartibles; no se consultaron ni introdujeron datos laborales reales. [Reglas y puesta en marcha](flows/employee-profile.md).

Verificación de Perfil: **1.240 pruebas aprobadas en 159 archivos, 0 fallos/pendientes**; 77 casos nuevos. TypeScript, ESLint y validación Prisma correctos. Auth/Prisma/Storage simulados; no prueba de SQL/RLS/concurrencia/descarga en navegador reales ni build/despliegue. Inventario actual: 24 páginas, 98 handlers, 49 módulos en `src/components`, 55 bibliotecas, 62 modelos y 41 migraciones; los recuentos anteriores son históricos.

Validación documental de Perfil: **124 Markdown, 0 enlaces locales/anclas rotos**, 24/24 rutas UI y recuentos de fuentes contrastados; `git diff --check` correcto.

**Aviso previo de duplicados en Gestoría (26-12-2026):** el aviso anterior se devolvía después de guardar y la UI solo mostraba un contador genérico de alertas. POST/PATCH ahora devuelve 409 `ACCOUNTING_DUPLICATE` antes de escribir, con coincidencias/autor/fecha/importe. Continuar exige confirmar los IDs revisados; coincidencias nuevas vuelven a avisar. El formulario conserva datos, enfoca el aviso, permite revisar en otra pestaña y no confirma por Enter; el listado presenta alertas persistidas. Se comparten reglas en `src/lib/accounting-invoice-duplicates.ts`, con bloqueo asesor por identidad y aislamiento `ReadCommitted`; edición bloquea la fila y excluye su propio ID. No se añade UNIQUE, migración ni revisión/limpieza global de históricos.

Verificación de duplicados: **1.163 pruebas aprobadas en 154 archivos, 0 fallos, 0 pendientes**, incluidas 18 regresiones nuevas; TypeScript y ESLint correctos. Auth/persistencia simuladas y servicios reales deshabilitados. La concurrencia se simula para verificar el orden bloqueo → cotejo → escritura; no demuestra el bloqueo real PostgreSQL. Sin consulta/modificación de datos reales ni build/navegador/despliegue. [Contrato](api/accounting.md#confirmación-de-posibles-capturas-duplicadas), [flujo y límites](flows/accounting.md#aviso-de-duplicado-antes-de-guardar).

Documentación contrastada con las fuentes modificadas: contexto, guía de LLM, fichas, API, flujo, reglas y manual actualizados; **0 enlaces locales/anclas rotos en 117 Markdown** y `git diff --check` correcto. Se incorpora la biblioteca de duplicados al mapa de servicios (51 archivos de `src/lib`).

**Contexto para agentes (21-12-2026):** se añade [LLM_GUIDE.md](LLM_GUIDE.md) y se actualizan `AGENTS.md`, contexto, índices, arquitectura, reglas y pruebas para distinguir responsabilidades, decisiones implementadas/propuestas y evidencia histórica. Contraste estático con páginas, navegación, proxy, formulario/listado de gastos, sugerencias de conciliación y configuración comercial. Aquella ampliación modificó solo documentación; conservó todos los cambios de aplicación previos y no reejecutó su suite ni consultó datos reales.

Validación documental: 117 Markdown revisados (`docs/`, README y AGENTS), **0 enlaces locales ni anclas Markdown rotos**, índice con **21/21 páginas** y `git diff --check` correcto. Contrastado el informe temporal previo de 1.145 pruebas/154 archivos, sin presentarlo como ejecución nueva.

**Separación de gastos corrientes:** se añaden `/admin/gastos` y `/socio/gastos` y su entrada en Gestión; Facturas deja de montar el seguimiento de gastos. Se reutilizan panel/formularios/APIs y permisos existentes; autorización/rechazo y pagos permanecen en Pagos. En esa entrega el inventario pasó a 21 páginas; los recuentos de la revisión inicial que figuran más abajo son históricos.

Verificación de esta separación (21-12-2026): **1.145 pruebas aprobadas en 154 archivos, 0 fallos**, con 24 casos nuevos de composición de páginas, navegación móvil/escritorio y acceso por proxy. TypeScript, ESLint, referencias locales y `git diff --check` correctos. Se conservaron los cambios anteriores de conciliación; sin migraciones ni operaciones sobre datos reales. No se verificó despliegue o navegador real.

**Trabajo posterior:** la [iniciativa de producto modular](modularization/README.md) modifica código del piloto Cupones y añade pruebas/configuración. Esta página conserva la evidencia de la revisión documental inicial; sus recuentos de archivos y resultados de pruebas no sustituyen el [informe de verificación del piloto](modularization/verification.md).

**Corrección posterior de conciliación:** se reprodujo sin datos reales que Gestoría podía mostrar un candidato por nombre aunque el servidor no hubiera consultado sus albaranes; además cambiar proveedor no recargaba la lista. Sugerencias ahora admite consulta explícita por proveedor, coincidencia única de nombre exacto solo para revisión y catálogo completo para selección. El panel recarga/cancela peticiones y descarta selecciones antiguas; no se relajan los requisitos fiscales de vinculación ni se migran datos. Véase [flujo actualizado](flows/accounting.md).

Verificación de esta corrección (21-12-2026): **1.121 pruebas aprobadas en 154 archivos, 0 fallos**, incluidas 12 regresiones nuevas; TypeScript, ESLint, enlaces locales y `git diff --check` correctos. Pruebas con persistencia/autenticación simuladas y configuración de servicios reales deshabilitada. No se consultaron los registros del proveedor comunicado ni se verificó un despliegue.

## Revisión documental inicial (histórica)

- **Fecha:** 19-12-2026.
- **Repositorio/revisión de código:** `cc0b69ab07f7e9a85896d886cfdcbf126d8c9bc5`.
- **Árbol inicial de la revisión documental:** limpio. La primera entrega modificó únicamente `docs/`; posteriormente se actualizó el `README.md` raíz a petición del usuario. No se cambió aplicación/configuración/esquema ni se instalaron dependencias.
- **Método:** lectura estática de fuentes/configuración/SQL/tests, extracción AST temporal de páginas/componentes/estados/handlers/controles/fetches, contraste de inventarios y pruebas locales aisladas.
- **Fuente de verdad:** código y migraciones de esa revisión. La documentación no certifica el estado del despliegue o base remota.

## Cobertura contrastada en la revisión inicial

| Unidad | Recuento | Ubicación |
|---|---:|---|
| Páginas UI | 19 | [Índice y ficha por ruta](pages/README.md) |
| Layouts | 2 | [Archivos especiales](pages/special-files.md) |
| Módulos de componentes propios | 49 | 47 de src/components + Providers + orders-client |
| Componentes fuera de páginas/layouts | 70 | [Índice por símbolo](components/README.md); internos en ficha de módulo |
| Flujos transversales | 11 | [Flujos](flows/README.md) |
| Archivos Route Handler | 94 | [API](api/README.md), una fila por archivo |
| Bibliotecas / hooks | 50 / 3 | [Mapa de servicios](architecture.md) |
| Modelos / enums Prisma | 58 / 28 | [Datos](data-model.md), esquema para definición íntegra |
| Migraciones SQL | 40 | Restricciones suplementarias en [datos](data-model.md) |
| Archivos de prueba | 148 | 1.080 pruebas aprobadas; [resultado y límites](testing.md) |

Hay **103 Markdown en docs**: 102 nuevos y el manual previo actualizado. Las 20 fichas de `pages/` son 19 páginas más especiales; los índices no se cuentan como fichas. Las 49 fichas de componentes incluyen secciones individuales para los 21 auxiliares internos adicionales.

Se contrastaron:

- Todas las rutas UI y todos los Route Handlers con sus fichas/filas y enlaces a fuentes.
- Los 47 módulos UI de src/components y los 2 módulos propios de app fuera de páginas/layouts; exclusión de tests/generated.
- Componentes auxiliares, props y defaults, estados/efectos, formularios, filtros, menús, acciones y callbacks. Inputs repetidos y acciones por fila se agrupan por comportamiento en lugar de duplicar cada instancia renderizada.
- Acciones de escritura hasta handler/servicio y modelo o servicio externo; capacidades API sin UI se identifican como tales.
- Enlaces relativos locales y referencias de fuente, inventario de modelos y recuentos.
- Privacidad: sin valores de `.env`, credenciales, nombres de cuentas seed ni datos personales de negocio.

Resultado de validación documental local: **0 enlaces relativos rotos**, 19/19 páginas y 47/47 módulos de src/components con fuente enlazada; 70/70 símbolos inventariados en sus fichas; 94/94 rutas en filas únicas del catálogo, sin sobrantes; 58/58 modelos y 50/50 bibliotecas presentes en sus inventarios.

## Inconsistencias y limitaciones confirmadas

| Hallazgo | Evidencia / implicación |
|---|---|
| README raíz atribuía biometría al acceso principal | Corregido en la actualización posterior del README: `/` solo contraseña; `/login` tiene WebAuthn |
| README mencionaba trustHost habilitado | Corregido en la actualización posterior del README: no aparece en `auth.ts` y NEXTAUTH_URL se utiliza para WebAuthn |
| Fondo no representa recaudación acumulada | Excluye ingresos de ventas; descuenta gastos corrientes no VOID, incluso rechazados/pendientes |
| Recepciones/conteos no actualizan stock ledger | POST/PATCH/DELETE guardan documentos/conteos, sin InventoryBalance; comparación no incorpora producción/merma |
| Reabrir mantiene revisión operativa | Turno reabierto no admite nuevas operaciones ordinarias de producción/merma |
| Reversa de stock admite negativos | `reverseInventoryTransaction` publica con allowNegative true para conservar la reversión aun si el producto ya se consumió |
| Gasto legacy tiene comportamiento UI débil | POST 410; PATCH/DELETE activos; ShiftCard no comprueba res.ok y editor de ingresos cierra antes de resultado |
| PARTNER puede llegar a `/admin` | Proxy permite gestores globalmente; APIs de administración siguen exigiendo ADMIN |
| Editar factura ofrecido a PARTNER puede fallar | PATCH factura solo ADMIN y condiciones de estado/vínculo |
| Borrados de catálogos/conteos ofrecidos a PARTNER pueden fallar | DELETE de ambos solo ADMIN; en catálogos también desactivar usa DELETE |
| confirmedById no registraba nuevo conformador | Corregido para nuevas validaciones el 31-12-2026: conformar guarda actor/fecha reales y audita antes/después. No reatribuye históricos; los pagos de facturas están retirados |
| Factura/archivo/conformidad no son atómicos | Fallo de fase posterior deja documento creado y reintentar alta puede duplicar/conflictar |
| Sugerencias GET pueden escribir | Estado sugerido/proveedor cambia sin confirmar vínculo |
| Vínculo a factura existente tiene criterios UI/API distintos | Selector por NIF o número, servidor por ambos; carga solo primeras 100 capturas |
| Exportaciones no garantizan cobertura completa | Captura vinculada excluida, factura DRAFT/ISSUE también fuera de operativa; rango de capturas usa createdAt |
| Transporte OCR y reconstruido pueden diferir | Bruto de preparación vive en estado UI, utilidad persistida suma transporte sin IVA automático |
| Un conteo por mes no tiene índice mensual | Comprobación previa en aplicación, unique solo timestamp |
| Descuento default diverge | Aplicación 10%, default histórico Prisma 15; creación actual pasa valor configurado |
| Compartir no demuestra envío | WhatsApp marca al abrir; Web Share al resolver; no acuse externo |
| Desentregar no revoca cupón | Uso/envío mantienen su circuito independiente |
| Cambio entidad en PaymentsPanel conserva selección posible | API debe rechazar cuenta/documento incompatible; no asumir reset total |
| Pagos no son transferencias | Movimiento interno ORDERED, sin banco externo |
| Errores de varias lecturas se silencian | Datos previos/vacío pueden parecer resultado correcto |
| Infraestructura SSR Supabase no consumida | Helpers existen, sin imports observados en src; no son autenticación principal |
| Cierre OCR y accesibilidad móvil no probados | `camera=()` y captura de archivo dependen navegador; overlays no garantizan foco/Escape |
| CSV escapa formato, no fórmulas | `csv.ts` cita comas/comillas/saltos, no neutraliza expresiones de hoja de cálculo; precaución al abrir texto de usuarios |

El manual previo se conservó y corrigió: permisos de desvinculación, sugerencias con efectos, creación de factura nueva, exportaciones/estados, totales de captura y advertencias de guardado parcial. La guía raíz [WhatsApp](../GUIA_META_WHATSAPP.md), pese al nombre Meta, ya describe correctamente el flujo manual y se enlaza sin cambiarla.

## Exclusiones de la revisión inicial y pendientes

No se ejecutaron migraciones, seed, reparaciones, scripts de informes sobre datos, peticiones de aplicación ni consultas remotas. No se leyó `.env`. Se consultó documentación pública de Supabase sin conectar al proyecto.

En la revisión inicial no se verificaron producción, RLS/grants/bucket reales, concurrencia SQL real, rendimiento, build/lint/typecheck independiente ni E2E/hardware. Lint y TypeScript sí se comprobaron en las entregas posteriores descritas arriba; los demás límites permanecen. Los tests simulados no prueban esos aspectos. Dependencias, cliente generado, `.next`, binarios/modelos OCR y recursos de terceros no se documentan como componentes propios.

Las capacidades de enums/modelos no implican UI/automatización implementada: no hay cron Meta ni banco ni generación automática de contratos por existir campos relacionados.

## Cómo actualizar

1. Registrar nueva revisión/fecha y conservar distinción código observado / hipótesis / verificación remota pendiente.
2. Contar archivos versionados propios, excluyendo tests/artefactos; comparar páginas, componentes internos y Route Handlers.
3. Actualizar ficha de página, componente, flujo y API del cambio; reglas/datos si afecta cálculos o persistencia.
4. Leer guías Next instaladas y migraciones actuales; verificar aliases/defaults/locks, no solo el camino de éxito.
5. Revisar cancelación/error/éxito parcial, permisos API y accesibilidad; no convertir ocultación UI en autorización.
6. Ejecutar pruebas con servicios aislados; guardar resultado y comandos sin secretos.
7. Validar enlaces/archivos referenciados, recuentos y ausencia de datos privados; comprobar diff.

Comandos de inventario seguros: `git ls-files 'src/app/**/page.tsx'`, `git ls-files 'src/app/api/**/route.ts'` y `git ls-files 'src/components/*.tsx' 'src/components/**/*.tsx'`. Filtrar `__tests__`/`*.test.*`; no usar un glob global que arrastre dependencias o `.next`.

[Índice de entrada](README.md).
