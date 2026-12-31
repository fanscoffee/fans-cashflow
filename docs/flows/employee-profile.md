# Perfil del empleado y gestión de equipo

Implementado en código el **28-12-2026**. La [migración de perfiles](../../prisma/migrations/20261228000000_add_employee_profiles/migration.sql) se aplicó por petición expresa a la base Supabase configurada. **Storage configurado el 29-12-2026:** `employee-documents` creado con autorización, privado, solo PDF y máximo 6 MiB; la clave servidor ya estaba configurada por el usuario y el SDK la aceptó. No se subieron ni abrieron nóminas durante esta activación.

Verificación de migración (28-12-2026): Prisma sin pendientes; cuatro tablas con RLS habilitado, sin SELECT para `anon`/`authenticated` ni políticas cliente; SELECT runtime `LIMIT 0`, sin leer filas laborales. Verificación de Storage (29-12-2026): SDK y catálogo confirman bucket privado, límite 6291456 bytes y MIME `application/pdf`; `storage.objects` mantiene RLS activo y cero políticas, sin añadir permisos públicos. No equivale a una prueba HTTP con usuarios reales ni a una carga/descarga de PDF real. Otros despliegues deben revisar su propia configuración.

El aviso «Configura el depósito employee-documents como privado» agrupaba varios fallos de consulta; en este caso se diagnosticó `Bucket not found`, no un bucket público ni una clave rechazada. La creación fue una operación de puesta en marcha autorizada, no un alta automática desde el formulario.

## Decisiones confirmadas

- **Administrador y socios** gestionan la información laboral. Nóminas mantiene su acceso actual en modo `legacy`; la restricción a responsables RRHH nominativos está preparada, pendiente de confirmar personas y activarla expresamente.
- El personal de Cafetería (`EMPLOYEE`/alias `EMPLEADO`) y Obrador (`BAKERY`/alias `OBRADOR`) **solo consulta sus propios datos** y descarga sus PDFs; no solicita vacaciones ni altera saldos. Incorporación completa de Obrador confirmada por el usuario el 31-12-2026; misma franja 06:30–21:30, sin cambiar roles ni permisos de caja.
- Registrar la fecha real de entrada en la empresa; no reutilizar la fecha de creación de la cuenta.
- Vacaciones: **2,5 días naturales por mes de alta, máximo 30 por año**, con prorrateo diario de meses incompletos.
- Cada **festivo realmente trabajado genera 1 día libre adicional**, fuera del máximo ordinario de 30. Requiere `worked=true` y `holiday=true`; marcar solo festivo no acredita trabajo ni genera descanso.
- **Acumulación desde 2026**, por decisión expresa: las vacaciones y compensaciones pendientes pasan a los años siguientes, sin caducidad automática ni límite de 30 sobre el saldo acumulado. No se incorporan saldos anteriores a 2026.
- Horarios previstos, trabajo realizado y festivos los registra el responsable. Los turnos de caja **no son fichajes** ni se usan para deducir asistencia.

## Pantallas y recorrido

| Actor | Ruta | Uso |
|---|---|---|
| Empleado | `/empleado/perfil`, enlace **Perfil** | Cuatro apartados: Nóminas, Mi horario, Días trabajados y festivos, Vacaciones |
| Obrador | `/obrador/perfil`, enlace **Perfil** | Los mismos cuatro apartados, exclusivamente de la persona autenticada; mantiene acceso a Encargos |
| Administrador | `/admin/equipo`, **Gestión → Equipo** | Seleccionar empleado y año; registrar/editar información |
| Socio | `/socio/equipo`, **Gestión → Equipo** | Mismas operaciones de gestión autorizadas |

Equipo abre por defecto **Cafetería → Calendario semanal**, con selector **Cafetería / Obrador** y **Perfiles y nóminas** para gestión individual del equipo seleccionado. Los calendarios, festivos, revisiones y publicaciones son independientes. Alternar equipos/vistas conserva los borradores locales de cada calendario visitado, sin publicarlos; salir/recargar pierde los borradores y avisa si hay cambios. **Mi horario** muestra solo el calendario publicado de la persona del perfil, también cuando lo abre un gestor, sin formularios ni cómputos de asistencia. Los registros anteriores y su gestión viven exclusivamente en **Días trabajados y festivos**.

El desplegable de Perfiles y nóminas consume `/api/empleados` (Cafetería) o `?team=BAKERY` (Obrador) y solo ofrece cuentas del rol correspondiente con acceso activo (`authVersion >= 0`). Una revocación las excluye tanto del cuadrante como del selector, sin borrar información. Reactivar la cuenta vuelve a hacerla seleccionable. Los históricos siguen conservados y sus consultas individuales por ID mantienen permisos de gestor; no se añade una pantalla de archivo/inactivos. La pertenencia se deriva del rol, no de una entidad de pagos ni del nombre.

Las páginas componen [EmployeeAreaPage](../components/employee-area-page.md) y [EmployeeProfilePanel](../components/employee-profile-panel.md). Los responsables comienzan por la fecha de entrada. Sin perfil configurado se muestra «Pendiente de configurar», no un saldo cero inventado.

Fuentes: [reglas y contratos compartidos](../../src/lib/employee-profile.ts), [servicio](../../src/lib/employee-profile-service.ts), [API](../api/employee-profile.md).

## Cálculo de vacaciones

Por cada mes del año seleccionado:

`2,5 × días naturales de alta dentro del mes y hasta la fecha de corte / días reales de ese mes`.

Incluye fecha de entrada y fecha de corte. Se suman los meses sin redondear intermedios; el resultado ordinario final se redondea a dos decimales y se limita a 30. La compensación por festivos se suma después, sin ese límite. Ejemplos:

- Alta anterior a enero, corte 31 de enero: **2,5 días**.
- Alta 15 de febrero de 2026, corte 28 de febrero: `2,5 × 14/28 = 1,25 días`.
- Año completo de alta, incluso bisiesto: **30 días**.

La fecha actual se interpreta en `Europe/Madrid`; las fechas laborales son DATE, no instantes de fichaje. El devengo depende de días de alta, no de cuántas jornadas se han marcado como trabajadas.

El resumen distingue:

- `carryover`: saldo de años anteriores desde 2026, devengado hasta hoy, menos todos sus periodos activos disfrutados o reservados; puede ser negativo.
- `carryoverAnnual`: previsión de ese saldo al comenzar el año seleccionado, suponiendo continuidad de alta. Solo difiere del anterior al consultar años futuros; no anticipa festivos futuros.
- `vacationEarned`: vacaciones ordinarias generadas hasta hoy, acotadas al año consultado.
- `vacationAnnual`: previsión de vacaciones ordinarias al 31 de diciembre si continúa de alta.
- `holidayEarned`: un día por fecha única con `worked && holiday`, del año consultado, desde el alta y hasta hoy. No anticipa festivos futuros.
- `earned`: total generado hasta hoy = `carryover + vacationEarned + holidayEarned`.
- `taken`: días naturales de vacaciones registrados hasta hoy.
- `reserved`: días registrados posteriores a hoy, dentro del año.
- `available`: `earned − taken − reserved`; puede ser negativo.
- `annual`: `carryoverAnnual + vacationAnnual + holidayEarned`; solo proyecta vacaciones ordinarias, no trabajo futuro en festivos.
- `annualRemaining`: `annual − taken − reserved`, **no devengo ya adquirido**.

Periodos que cruzan el 31 de diciembre se reparten por año, sin descontar dos veces los mismos días. Desde 2026 se acumula el saldo pendiente: suma de devengos ordinarios de años anteriores y festivos realmente trabajados, menos vacaciones activas de esos años. El primer año se prorratea desde la fecha de alta; los déficits también se conservan. Se recalcula en cada lectura, sin crear créditos persistidos ni ejecutar un cierre anual; corregir jornadas o anular vacaciones históricas actualiza el arrastre.

Ejemplo: en 2026 se generan 30 días ordinarios y 2 por festivos trabajados, y se disfrutan 20: **12 días acumulados para 2027**. A 31 de enero de 2027, sin nuevos festivos ni vacaciones, hay **14,5 días devengados disponibles** (12 + 2,5).

La lectura para calcular el arrastre consulta únicamente el perfil autorizado, desde 2026 hasta el final del año seleccionado; las listas de jornadas/vacaciones y las nóminas siguen limitadas al año solicitado (incluidos periodos que lo atraviesan). Consultar 2026 o años anteriores no añade arrastre. Sin reglas de convenio, suspensiones de contrato ni fecha de baja implementadas. La fiabilidad depende del histórico registrado por responsables: no se reconstruye desde caja ni se modifican registros reales automáticamente.

Ejemplo: **15 días ordinarios + 2 festivos trabajados = 17 generados hasta hoy**; con un año completo de alta, la previsión es 32. Los periodos de descanso se registran desde Vacaciones y se descuentan del saldo conjunto, sin una bolsa de consumo separada. No se duplica la compensación al guardar otra vez una jornada: se recalcula desde los registros actuales; desmarcar trabajado/festivo elimina su aportación. No se modifican jornadas existentes automáticamente ni se necesita migración para esta regla.

## Jornadas y vacaciones registradas

`EmployeeDay` tiene una fila por empleado/fecha, con texto de horario previsto, `worked`, `holiday`, nombre del festivo y notas visibles al empleado. El calendario de festivos se marca manualmente por empleado; no hay importación oficial ni plus salarial automático. La compensación implementada es exclusivamente 1 día libre por festivo trabajado.

Guardar horario **no** marca trabajado. No se permite marcar trabajo futuro, anterior al alta ni durante vacaciones activas. Al editar se exige la versión `updatedAt` leída para evitar sobrescribir cambios de otro responsable.

Vacaciones: los responsables registran periodos directamente; todos sus días cuentan, incluidos fines de semana/festivos. Se rechazan periodos invertidos, anteriores al alta, solapados o con jornadas ya trabajadas. Anular fija `cancelledAt` y recalcula el saldo; no borra el histórico. Una corrección requiere anular y registrar el periodo correcto.

El registro administrativo puede reflejar vacaciones que superen el devengo actual o anual: los saldos negativos no se ocultan y la UI advierte de exceso respecto al devengo actual. No es un motor de autorización de solicitudes.

Cambiar la fecha de entrada no puede dejar jornadas o vacaciones activas anteriores a ella. Mutaciones serializadas por empleado mediante advisory lock `(6432104, hashtext(userId))`; lecturas consistentes con `RepeatableRead`. Todas las modificaciones generan `AuditEvent` sin entidad de pagos.

La UI advierte de los festivos marcados pero no trabajados y permite **Confirmar festivo trabajado (+1 día libre)** sobre una jornada pasada, con confirmación, conservando horario, nombre del festivo, notas y versión. No se convierten todos los festivos en asistencia automáticamente.

## Calendario semanal publicado

Implementación local añadida el **29-12-2026**; migración `20261229000000_add_employee_weekly_schedules` **aplicada y verificada con autorización** en la base configurada ese día. Falta subir/desplegar el código; otros destinos deben aplicar su propia migración. No transforma ni importa automáticamente los textos históricos de `EmployeeDay.schedule`.

1. ADMIN/PARTNER abre Equipo → Cafetería u Obrador → Calendario semanal y selecciona semana (lunes–domingo).
2. Ve a los empleados con acceso activo; quienes no tienen fecha de entrada no son asignables. Arrastra personas/bloques o usa el formulario etiquetado para añadir, mover, editar horas o eliminar.
   La franja habitual es **06:30–21:30**. Para cambiar duración, estira el borde superior/inferior del bloque: previsualiza horas y totales, ajusta en pasos de 15 minutos, sin solapes por persona ni formulario obligatorio. Soltar actualiza solo el borrador; Escape/cancelación revierte el gesto. Admite flechas arriba/abajo en los tiradores. Horarios antiguos fuera de franja se muestran completos, sin corrección automática; API/esquema mantienen compatibilidad de día completo.
3. Admite turnos partidos y personas simultáneas; impide solapamientos de una misma persona, fechas fuera de semana, trabajo anterior al alta y asignaciones durante vacaciones activas.
4. Marca los festivos de la semana una vez por fecha. Es **planificación**, no asistencia ni devengo.
5. **Guardar y publicar semana** sustituye atómicamente los bloques del equipo activo y aumenta revisión, conservando bloques históricos de cuentas revocadas; cada empleado puede consultar **solo su horario**, según decisión expresa, nunca el equipo completo. No se envían notas, nóminas ni saldos ajenos.
6. Tras un festivo trabajado, el gestor lo confirma explícitamente desde el calendario publicado o el perfil. POST requiere revisión vigente y bloque publicado de esa persona/fecha, comprueba alta, fecha no futura y ausencia de vacaciones. Crea/completa `EmployeeDay` con trabajado+festivo, conservando otros campos existentes. Si ya estaba confirmado, no escribe ni duplica descanso.

Persistencia: `EmployeeScheduleWeek` (único equipo/lunes, revisión positiva, festivos y publicación) y `EmployeeScheduleBlock` (perfil/fecha/minutos locales). No hay relación con Shift, nómina, salario o pagos. Los borradores solo viven en el navegador; al publicar se conserva antes/después en `AuditEvent`, no una segunda copia editable de la semana anterior.

Concurrencia: lock `(6432105, hashtext(clave))` antes de leer revisión: clave `lunes` para Cafetería (conserva lock previo) o `BAKERY:lunes` para Obrador; después locks de empleado en orden estable, compartidos con altas/vacaciones/asistencia. `expectedRevision=0` solo crea si no existe semana **de ese equipo**; cambios obsoletos dan 409 sin sustituir el cuadrante. La confirmación de festivos toma el mismo lock de equipo/semana y después el del empleado. Lecturas consistentes `RepeatableRead`; GET no crea semanas.

Acceso activo del cuadrante conjunto y selector de perfiles: rol EMPLOYEE para Cafetería o BAKERY para Obrador y `authVersion >= FIRST_ACTIVE_AUTH_VERSION` (0), conforme a `user-access.ts`. Revocados excluidos de empleados/bloques/vacaciones del equipo activo y del desplegable. El gestor conserva consultas individuales por ID de históricos sin volver a añadirlos al calendario/selector ni habilitar asignaciones. PUT/POST rechazan personas de otro equipo incluso con acceso activo. No se borran perfiles, nóminas, jornadas ni bloques. No se implementa una fecha de baja laboral ni se infiere del nombre/horario. Cambiar roles no traslada bloques históricos entre equipos automáticamente.

Mi horario usa GET semanal con `userId` del perfil, no del gestor ni de toda la plantilla. La API y el servicio verifican que EMPLOYEE/BAKERY solo soliciten el suyo; ADMIN/PARTNER pueden consultar al seleccionado. El equipo personal se resuelve en servidor desde el rol, no se confía en un selector del navegador; un equipo incompatible se deniega. Filtros de identidad, bloques y ausencias aplicados en servidor a la misma persona. La UI fuerza consulta sin paleta, tiradores, publicación ni confirmación de asistencia; cambios de persona/semana abortan respuestas obsoletas. Semana sin turnos muestra vacío explícito, no el formulario anterior. Los borradores no aparecen hasta «Guardar y publicar semana».

PUT y POST vuelven a comprobar acceso activo: una pantalla antigua no puede asignar ni confirmar turnos de una cuenta revocada. Se adquieren locks de empleados y `FOR SHARE` sobre las cuentas afectadas en orden estable, antes de consultar estado y escribir, para coordinar con revocación/reactivación que actualiza User. PUT bloquea también las cuentas de los bloques anteriores y solo sustituye bloques de cuentas activas; los ocultos no se borran por faltar en el payload. Una reactivación válida vuelve a hacer visible la cuenta y sus bloques conservados.

Cambiar fecha de entrada también comprueba bloques publicados. Registrar vacaciones posteriormente no borra el plan: al recargar, el calendario señala el conflicto y excluye esos bloques de cobertura; el responsable corrige/publica. Cambiar/borrar planificación o desmarcar festivo de la semana **no revierte** asistencia ya confirmada; se corrige en el perfil con auditoría.

Cobertura: segmentos según las horas exactas de cada bloque, con nombres y número de personas simultáneas; sin personal se muestra gris. Franja operativa visual 06:30–21:30; no hay dotación mínima, descansos legales, alertas reglamentarias, cálculo salarial, turnos nocturnos que crucen medianoche en un único bloque ni notificaciones. El arrastre de vacaciones se calcula en el perfil, no en la planificación. Horas previstas de reloj local, no cómputo salarial de cambios de hora.

Seguridad: ambas tablas con RLS y sin grants/políticas cliente; Auth.js/Prisma servidor comprueba roles/propiedad. El empleado se filtra en consultas de bloques, identidad y ausencias, no después de descargar el equipo al cliente. [Panel y estados](../components/employee-weekly-schedule.md), [API](../api/employee-profile.md).

## Nóminas privadas

Permiso de RRHH preparado por decisión del 30-12-2026: modo predeterminado `legacy` conserva gestores actuales; `restricted` usa IDs nominativos ADMIN/PARTNER, sin ampliar acceso a empleados ni cambiar permisos de horarios. **No activado hasta confirmar responsables.** GET del perfil comunica permisos y no consulta documentos sin autorización. Descarga autorizada audita actor/empleado/documento antes de enviar el PDF; si falla la auditoría no entrega. No demuestra apertura del archivo por el destinatario. [Guía de activación](../security-hardening.md).

PDF real por cabecera `%PDF-`, MIME `application/pdf`, tamaño positivo hasta **6 MiB**. Se publica para un empleado y mes/año; se admite más de un PDF por periodo (p. ej., paga extra).

- Depósito separado `employee-documents`; el servidor comprueba que existe y no es público antes de operar.
- Ruta de objeto aleatoria por empleado/año, creada solo en servidor. No se devuelve `storageKey` al cliente.
- Descarga a través de API autenticada: propietario empleado o administrador/socio. No se generan URLs firmadas compartibles.
- PDF servido como adjunto, `nosniff` y `Cache-Control: private, no-store`.
- Retirar nómina marca `withdrawnAt`: deja de ser descargable desde la API y conserva documento privado/auditoría. No revoca copias descargadas ni una descarga ya autorizada en curso.
- Si falla la transacción de metadatos tras subir, se solicita borrado del archivo; un fallo externo de compensación puede dejar un objeto huérfano.

No se calculan salarios ni se crean facturas, gastos o pagos operativos. No hay firma de nóminas, antivirus o política automática de retención legal.

## Activación segura

### Ampliación a Obrador (31-12-2026, aplicada)

La nueva migración [`20261231010000_add_employee_schedule_teams`](../../prisma/migrations/20261231010000_add_employee_schedule_teams/migration.sql) añade `EmployeeTeam` y `EmployeeScheduleWeek.team`, con valor predeterminado **COFFEE_SHOP** para todas las semanas existentes, y sustituye unicidad de lunes por equipo/lunes. Conserva IDs, revisiones, festivos, bloques, restricciones, RLS y permisos; no crea ni modifica cuentas, perfiles, nóminas, jornadas o vacaciones. No publica horarios ni copia semanas a Obrador.

**Aplicada y verificada por petición expresa el 31-12-2026 en la base configurada.** Preflight de ambas conexiones confirmó mismo proyecto runtime/CLI/Next/Storage, 44 migraciones previas completas con checksums correctos y única pendiente la de equipos. Prisma 7.10.0 aplicó solo esta migración, sin modificar su SQL. Después: **45 completas, 0 pendientes/fallidas**, checksums correctos, enum/default/índice equipo-lunes correctos, índice anterior retirado, constraints/FKs conservados, seis tablas laborales con RLS y sin políticas ni grants PUBLIC/anon/authenticated. SELECT por ambas conexiones con `LIMIT 0`, sin leer filas laborales ni publicar semanas de prueba. Informe privado `employee-teams-migration-verification.json` en temporal OpenCode.

Código todavía local, sin commit/push ni despliegue en esta operación. Coordinar despliegue para no mantener servidores antiguos publicando cuando ya haya semanas de Obrador. Otros destinos requieren su propia migración; columna ausente produce 503, no un fallback que mezcle equipos. Tras crear semanas de Obrador no basta con volver al cliente antiguo: presupone un único cuadrante por lunes. No borrar semanas para revertir. No se verificó navegador/HTTP real ni se crearon perfiles o registros laborales.

En destino verificar con cuentas autorizadas que publicar Obrador no altera Cafetería y viceversa, y que cada trabajador solo consulta sus datos. Configurar expresamente las fechas reales de alta desde **Obrador → Perfiles y nóminas**; no se infieren ni se cargan nóminas reales automáticamente. Mismo bucket privado y política RRHH existentes, sin activar `restricted` ni cambiar responsables/variables.

### Preparación original de perfiles y documentos

1. Revisar/aplicar la migración con el procedimiento de despliegue y copias de seguridad habitual, primero en entorno aislado. Regenerar cliente Prisma.
2. Las cuatro tablas nuevas tienen RLS habilitado, sin políticas públicas, y revocación de grants `anon`/`authenticated` si existen. Verificar que la conexión Prisma usa un rol servidor autorizado (propietario/BYPASSRLS según la infraestructura). **No** resolverlo concediendo acceso público o usando `auth.uid()` para IDs Auth.js.
3. Crear en Storage el depósito **privado** `employee-documents`, restringido a PDF/6 MiB. No crear políticas cliente amplias; revisar también políticas globales existentes sobre `storage.objects` que pudieran incluir este depósito.
4. Mantener `SUPABASE_SERVICE_ROLE_KEY` exclusivamente en servidor; se reutiliza la configuración existente, no hay variables nuevas.
5. Verificar en destino: empleado A no puede consultar/descargar datos de B; empleado no puede escribir; ADMIN/PARTNER sí; nómina retirada no se sirve; bucket/objetos no accesibles públicamente.
6. Registrar fechas de entrada, jornadas, vacaciones históricas y publicar PDFs. No se importó ni inventó información real.

Sin migración, la API informa 503 cuando detecta tablas ausentes; sin depósito privado, fallan las operaciones de nóminas de forma cerrada. Es una funcionalidad nueva, **no** un módulo comercial extra ni un sistema de fichaje reglamentario.

## Empezar a publicar nóminas

1. En el Dashboard del **mismo proyecto Supabase**, abrir **Storage → New bucket** y crear `employee-documents` con **Public desactivado**, límite **6 MiB / 6291456 bytes** y MIME permitido `application/pdf`.
2. No añadir políticas de lectura pública ni de acceso general a usuarios autenticados. Revisar políticas globales existentes antes de subir documentos laborales.
3. En **Settings → API Keys**, obtener una **clave secreta de servidor**, no la publishable/anon. La implementación actual la lee de `SUPABASE_SERVICE_ROLE_KEY`: introducir su valor directamente en `.env` local y en el gestor de secretos del despliegue cuando corresponda. Nunca enviarla por chat, añadir `NEXT_PUBLIC_` ni subirla a Git.
4. Reiniciar el servidor local para que lea la variable. Conservar `NEXT_PUBLIC_SUPABASE_URL` apuntando al mismo proyecto.
5. Iniciar sesión como ADMIN o SOCIO → **Gestión → Equipo** → seleccionar empleado.
6. Registrar y guardar su **fecha de entrada**, si aún no está configurada.
7. Seleccionar el **año**, apartado **Nóminas**, mes y PDF individual del empleado; pulsar **Publicar nómina**. No subir un PDF colectivo con las nóminas de varias personas.
8. El empleado entra con su propia cuenta → **Perfil → Nóminas** y descarga únicamente sus documentos. ADMIN/PARTNER mantienen acceso de gestión a todos mientras siga `legacy`; con RRHH restringido solo los responsables nominados gestionan/consultan nóminas ajenas. No activar sin confirmarlos.

La vinculación al empleado se hace desde Equipo al publicar; no basta con copiar archivos manualmente al bucket. Si se publicó al empleado equivocado, retirar el documento y publicarlo para el correcto. Retirar no revoca archivos ya descargados.
