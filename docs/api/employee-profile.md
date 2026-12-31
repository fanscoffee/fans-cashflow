# API — perfiles laborales

**5 Route Handlers**. Auth.js/`withAuth` en todos; no Supabase Auth. Respuestas de datos/descargas privadas con `no-store`. [Flujo, reglas y activación](../flows/employee-profile.md).

| URL | Métodos / acceso | Contrato | Fuente |
|---|---|---|---|
| `/api/empleados` | GET ADMIN/PARTNER | `team=COFFEE_SHOP` (predeterminado, rol EMPLOYEE) o `BAKERY` (rol BAKERY), solo cuentas activas (`authVersion >= 0`) y campos id/nombre/email; equipo inválido da 400 | [route](../../src/app/api/empleados/route.ts) |
| `/api/empleados/horarios` | GET EMPLOYEE/BAKERY (solo propio) o gestor; PUT/POST gestor | Consulta/publicación semanal por equipo y confirmación explícita de festivo trabajado; contrato abajo | [route](../../src/app/api/empleados/horarios/route.ts) |
| `/api/empleados/[userId]` | GET propietario EMPLOYEE/BAKERY o gestor; PATCH gestor | GET `year` 1900–2199, perfil/jornadas/vacaciones/PDFs/resumen; sin alta no inventa saldo. PATCH acciones descritas abajo | [route](../../src/app/api/empleados/[userId]/route.ts) |
| `/api/empleados/[userId]/nominas` | POST gestor | multipart `year`, `month` 1–12, `file` PDF hasta 6 MiB; requiere perfil configurado, valida contenido y privacidad del bucket, publica/audita | [route](../../src/app/api/empleados/[userId]/nominas/route.ts) |
| `/api/empleados/nominas/[id]` | GET propietario o gestor; DELETE gestor | GET devuelve el PDF, no URL/clave Storage; recurso ajeno/inexistente/retirado da 404. DELETE retira lógicamente/audita, conserva objeto privado | [route](../../src/app/api/empleados/nominas/[id]/route.ts) |

GET incluye en `balance` el desglose `carryover`, `carryoverAnnual`, `vacationEarned`, `vacationAnnual`, `holidayEarned`. `earned = carryover + vacationEarned + holidayEarned`; `annual = carryoverAnnual + vacationAnnual + holidayEarned`. `available` y `annualRemaining` descuentan periodos disfrutados y reservados del año seleccionado. Solo cuentan festivos realmente trabajados desde el alta y hasta hoy.

Desde 2026 se arrastra el saldo ordinario y compensatorio de años anteriores, descontando sus vacaciones activas una sola vez. `carryoverAnnual` prevé el arrastre al comienzo del año consultado si es futuro, sin anticipar festivos; `carryover` solo incorpora devengo adquirido hasta hoy. Ambos pueden ser negativos y valen cero al consultar 2026 o años anteriores. El cálculo lee histórico del mismo perfil desde 2026, pero `days`, `vacations` y `payslips` mantienen su alcance anual. No se escribe ningún crédito ni contador persistido. [Fórmulas y límites](../flows/employee-profile.md#cálculo-de-vacaciones).

PATCH usa unión discriminada `action`:

- `PROFILE`: `startDate` YYYY-MM-DD, `expectedUpdatedAt` obligatorio en la práctica si ya existe perfil.
- `DAY`: `date`, `schedule?`, `worked:boolean`, `holiday:boolean`, `holidayName?`, `notes?`, `expectedUpdatedAt` si existe la jornada.
- `VACATION`: `startsOn`, `endsOn`, `notes?`. Registra periodo, no solicitud.
- `CANCEL_VACATION`: `id`, que debe pertenecer al perfil objetivo y estar activo.

EMPLOYEE/EMPLEADO y BAKERY/OBRADOR no pueden llamar a ninguna mutación, aunque envíen su propio `userId` o cambien la UI. Ambos roles admiten perfil completo; no se crean perfiles para gestores ni roles desconocidos. La propiedad también se comprueba al descargar PDFs; la incorporación de Obrador no le concede permisos de gestión ni de caja.

Errores: 401 sin sesión, 403 permiso, 400 formato/regla inválida, 404 recurso, 409 versión/solapamiento/incompatibilidad, 503 migración/Storage no preparado, 502 descarga/subida externa fallida. No se exponen errores internos ni valores de conexión.

La API devuelve nombres de archivo y enlaces propios, nunca credenciales, rutas de objeto, contraseñas o información de otros empleados en la consulta personal. [Permisos compartidos](../../src/lib/employee-profile.ts), [HTTP](../../src/lib/employee-profile-http.ts).

**RRHH por fases:** `PAYROLL_ACCESS_MODE=legacy` mantiene ADMIN/PARTNER; `restricted` permite gestionar/leer nóminas ajenas solo a los IDs ADMIN/PARTNER confirmados en `PAYROLL_MANAGER_USER_IDS`. EMPLOYEE/BAKERY conservan consulta propia, incluso en modo restringido; incluir sus IDs en la lista no los convierte en gestores. La restricción aún no se ha activado; no cambia horarios/jornadas/vacaciones. GET del perfil añade `payrollAccess: {read, manage}` y no consulta ni devuelve metadatos de nóminas cuando se deniega. Subida/retirada/descarga verifican el mismo permiso en servidor.

GET de descarga autorizado genera `EMPLOYEE_PAYSLIP_SERVED` con actor/empleado/ID antes de responder; si falla auditoría no entrega PDF. Es entrega preparada, no prueba de apertura por el usuario. No registra contenido ni claves. Este GET ahora escribe auditoría; no ejecutarlo como una lectura inocua en investigaciones. [Activación y pendientes](../security-hardening.md).

## Cuadrante semanal

- GET `week`: lunes YYYY-MM-DD, por defecto semana actual Madrid; devuelve `team`, `startsOn`, `revision` (0 si inexistente), `publishedAt`, `holidayDates`, `employees` (id/nombre/alta), `blocks` (id/userId/date/startsAt/endsAt), `vacations` (userId/startsOn/endsOn). EMPLOYEE/BAKERY obtienen exclusivamente su identidad, bloques y ausencias mediante filtros SQL. Sin correos, notas ni metadatos de nóminas. GET no escribe.
- GET `team?`: `COFFEE_SHOP` o `BAKERY`, valor distinto/vacío da 400. En cuadrante conjunto de gestor, ausencia equivale a Cafetería. En consulta personal se deriva del rol autenticado o del rol persistido de la persona seleccionada por el gestor; un equipo explícito incompatible da 403, nunca un calendario ajeno.
- GET `userId?`: selector individual (1–100 caracteres no vacíos). ADMIN/PARTNER pueden consultar al empleado seleccionado; EMPLOYEE/BAKERY solo pueden indicar su propio ID (otro ID da 403 antes de consultar). Identidad, bloques y ausencias se filtran en servidor a la misma persona; empleado inexistente/rol no laboral da 404. Sin parámetro se mantiene el cuadrante activo del equipo elegido para gestores y solo propio para trabajadores.
- PUT: `{ team?, startsOn, expectedRevision, holidayDates: string[], blocks: [{ userId, date, startsAt, endsAt }] }`. `team` predeterminado COFFEE_SHOP para clientes anteriores; la nueva UI envía equipo explícito. Máximo 500 bloques y 7 festivos; minutos locales enteros `0 ≤ entrada < salida ≤ 1440`, fechas de la semana, sin solapes por persona ni vacaciones/prealta. Publica semana completa **solo de ese equipo**, con revisión/festivos propios y sustitución atómica; devuelve `{ revision, publishedAt }`. Persona de otro equipo o inactiva da 409 bajo locks. Body limitado a 200.000 caracteres.
- POST: `{ team?, startsOn, expectedRevision, userId, date }`, mismo predeterminado COFFEE_SHOP. Confirma festivo realmente trabajado, no publica. Requiere festivo y bloque ya publicados de ese equipo, cuenta activa de ese equipo, día no futuro y no coincidente con vacaciones. Conserva campos de jornadas existentes, audita y devuelve `{ ok:true, alreadyConfirmed:boolean }`. Repetir no duplica descanso; body hasta 2.000 caracteres.
- Actor siempre de sesión. Empleado no puede escribir ni elegir otro usuario para su GET. 409 revisión obsoleta/ausencia incompatible; 400 formato/fechas/solapamiento; 413 petición excesiva; 503 tablas ausentes.

GET del cuadrante conjunto y GET del directorio `/api/empleados` excluyen cuentas revocadas (`authVersion < 0`), también para gestores. El acceso individual por ID autorizado de un gestor permite leer el historial conservado sin volver a incluir la cuenta en el desplegable ni habilitar asignaciones. EMPLOYEE/BAKERY siempre conservan propiedad/acceso activo del calendario. PUT y POST de horarios mantienen 409 para asignar/confirmar una cuenta inactiva bajo locks; no se borran datos laborales.

El calendario por equipos requiere la migración `20261231010000_add_employee_schedule_teams`, **aplicada y verificada con autorización el 31-12-2026 en la base configurada**, con 45 completas y checksums correctos. Otros destinos deben aplicarla: tabla/columna ausente (`P2021`/`P2022`) responde 503 privado, sin exponer errores internos. Las semanas existentes conservan equipo Cafetería, identidad, revisión y bloques. Código aún local, sin desplegar. [Activación coordinada y límites de reversión](../flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada).

La UI usa franja local 06:30–21:30 y redimensionado directo con pasos de 15 minutos; no cambia este contrato ni recorta horarios históricos al leer. El API mantiene minutos 0–1440 para compatibilidad.

[Reglas puras](../../src/lib/employee-schedule.ts) · [Transacciones y filtros](../../src/lib/employee-schedule-service.ts) · [Flujo](../flows/employee-profile.md#calendario-semanal-publicado).
