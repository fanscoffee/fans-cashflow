# Perfil del empleado y gestión de equipo

Implementado en código el **28-12-2026**. La [migración de perfiles](../../prisma/migrations/20261228000000_add_employee_profiles/migration.sql) se aplicó posteriormente, por petición expresa, a la base Supabase configurada en este proyecto. **Storage sigue pendiente:** no existe el depósito `employee-documents` y falta `SUPABASE_SERVICE_ROLE_KEY` en el entorno local revisado. No se crearon perfiles ni se subieron nóminas reales.

Verificación posterior: Prisma sin migraciones pendientes; cuatro tablas con RLS habilitado, sin SELECT para `anon`/`authenticated` ni políticas cliente; conexión runtime con SELECT verificado mediante `LIMIT 0`, sin leer filas de empleados. En `storage.objects` se observaron cero políticas existentes, pero el bucket aún no está creado. No equivale a una prueba HTTP con usuarios reales ni a verificación de carga/descarga Storage. Otros despliegues deben aplicar sus propias migraciones.

## Decisiones confirmadas

- **Administrador y socios** gestionan la información laboral y pueden consultar nóminas de los empleados.
- El empleado (`EMPLOYEE`/alias `EMPLEADO`) **solo consulta sus propios datos** y descarga sus PDFs; no solicita vacaciones ni altera saldos.
- Registrar la fecha real de entrada en la empresa; no reutilizar la fecha de creación de la cuenta.
- Vacaciones: **2,5 días naturales por mes de alta, máximo 30 por año**, con prorrateo diario de meses incompletos.
- Horarios previstos, trabajo realizado y festivos los registra el responsable. Los turnos de caja **no son fichajes** ni se usan para deducir asistencia.

## Pantallas y recorrido

| Actor | Ruta | Uso |
|---|---|---|
| Empleado | `/empleado/perfil`, enlace **Perfil** | Cuatro apartados: Nóminas, Mi horario, Días trabajados y festivos, Vacaciones |
| Administrador | `/admin/equipo`, **Gestión → Equipo** | Seleccionar empleado y año; registrar/editar información |
| Socio | `/socio/equipo`, **Gestión → Equipo** | Mismas operaciones de gestión autorizadas |

Las páginas componen [EmployeeAreaPage](../components/employee-area-page.md) y [EmployeeProfilePanel](../components/employee-profile-panel.md). Los responsables comienzan por la fecha de entrada. Sin perfil configurado se muestra «Pendiente de configurar», no un saldo cero inventado.

Fuentes: [reglas y contratos compartidos](../../src/lib/employee-profile.ts), [servicio](../../src/lib/employee-profile-service.ts), [API](../api/employee-profile.md).

## Cálculo de vacaciones

Por cada mes del año seleccionado:

`2,5 × días naturales de alta dentro del mes y hasta la fecha de corte / días reales de ese mes`.

Incluye fecha de entrada y fecha de corte. Se suman los meses sin redondear intermedios; el resultado final se redondea a dos decimales y se limita a 30. Ejemplos:

- Alta anterior a enero, corte 31 de enero: **2,5 días**.
- Alta 15 de febrero de 2026, corte 28 de febrero: `2,5 × 14/28 = 1,25 días`.
- Año completo de alta, incluso bisiesto: **30 días**.

La fecha actual se interpreta en `Europe/Madrid`; las fechas laborales son DATE, no instantes de fichaje. El devengo depende de días de alta, no de cuántas jornadas se han marcado como trabajadas.

El resumen distingue:

- `earned`: generadas hasta hoy, acotadas al año consultado.
- `taken`: días naturales de vacaciones registrados hasta hoy.
- `reserved`: días registrados posteriores a hoy, dentro del año.
- `available`: `earned − taken − reserved`; puede ser negativo.
- `annual`: previsión al 31 de diciembre si continúa de alta.
- `annualRemaining`: `annual − taken − reserved`, **no devengo ya adquirido**.

Periodos que cruzan el 31 de diciembre se reparten por año. No hay arrastre automático de saldos, reglas de convenio, suspensiones de contrato ni fecha de baja implementadas. Los datos históricos deben introducirlos los responsables: no se reconstruyen desde caja.

## Jornadas y vacaciones registradas

`EmployeeDay` tiene una fila por empleado/fecha, con texto de horario previsto, `worked`, `holiday`, nombre del festivo y notas visibles al empleado. El calendario de festivos se marca manualmente por empleado; no hay importación oficial ni cálculo de compensaciones por festivos.

Guardar horario **no** marca trabajado. No se permite marcar trabajo futuro, anterior al alta ni durante vacaciones activas. Al editar se exige la versión `updatedAt` leída para evitar sobrescribir cambios de otro responsable.

Vacaciones: los responsables registran periodos directamente; todos sus días cuentan, incluidos fines de semana/festivos. Se rechazan periodos invertidos, anteriores al alta, solapados o con jornadas ya trabajadas. Anular fija `cancelledAt` y recalcula el saldo; no borra el histórico. Una corrección requiere anular y registrar el periodo correcto.

El registro administrativo puede reflejar vacaciones que superen el devengo actual o anual: los saldos negativos no se ocultan y la UI advierte de exceso respecto al devengo actual. No es un motor de autorización de solicitudes.

Cambiar la fecha de entrada no puede dejar jornadas o vacaciones activas anteriores a ella. Mutaciones serializadas por empleado mediante advisory lock `(6432104, hashtext(userId))`; lecturas consistentes con `RepeatableRead`. Todas las modificaciones generan `AuditEvent` sin entidad de pagos.

## Nóminas privadas

PDF real por cabecera `%PDF-`, MIME `application/pdf`, tamaño positivo hasta **6 MiB**. Se publica para un empleado y mes/año; se admite más de un PDF por periodo (p. ej., paga extra).

- Depósito separado `employee-documents`; el servidor comprueba que existe y no es público antes de operar.
- Ruta de objeto aleatoria por empleado/año, creada solo en servidor. No se devuelve `storageKey` al cliente.
- Descarga a través de API autenticada: propietario empleado o administrador/socio. No se generan URLs firmadas compartibles.
- PDF servido como adjunto, `nosniff` y `Cache-Control: private, no-store`.
- Retirar nómina marca `withdrawnAt`: deja de ser descargable desde la API y conserva documento privado/auditoría. No revoca copias descargadas ni una descarga ya autorizada en curso.
- Si falla la transacción de metadatos tras subir, se solicita borrado del archivo; un fallo externo de compensación puede dejar un objeto huérfano.

No se calculan salarios ni se crean facturas, gastos o pagos operativos. No hay firma de nóminas, antivirus o política automática de retención legal.

## Activación segura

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
8. El empleado entra con su propia cuenta → **Perfil → Nóminas** y descarga únicamente sus documentos. ADMIN/PARTNER mantienen acceso de gestión a todos, según la decisión del producto.

La vinculación al empleado se hace desde Equipo al publicar; no basta con copiar archivos manualmente al bucket. Si se publicó al empleado equivocado, retirar el documento y publicarlo para el correcto. Retirar no revoca archivos ya descargados.
