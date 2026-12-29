# API — perfiles laborales

**4 Route Handlers**. Auth.js/`withAuth` en todos; no Supabase Auth. Respuestas de datos/descargas privadas con `no-store`. [Flujo, reglas y activación](../flows/employee-profile.md).

| URL | Métodos / acceso | Contrato | Fuente |
|---|---|---|---|
| `/api/empleados` | GET ADMIN/PARTNER | Directorio de usuarios EMPLOYEE, solo id/nombre/email; no contraseñas ni datos bancarios | [route](../../src/app/api/empleados/route.ts) |
| `/api/empleados/[userId]` | GET propietario EMPLOYEE o gestor; PATCH gestor | GET `year` 1900–2199, perfil/jornadas/vacaciones/PDFs/resumen; sin alta no inventa saldo. PATCH acciones descritas abajo | [route](../../src/app/api/empleados/[userId]/route.ts) |
| `/api/empleados/[userId]/nominas` | POST gestor | multipart `year`, `month` 1–12, `file` PDF hasta 6 MiB; requiere perfil configurado, valida contenido y privacidad del bucket, publica/audita | [route](../../src/app/api/empleados/[userId]/nominas/route.ts) |
| `/api/empleados/nominas/[id]` | GET propietario o gestor; DELETE gestor | GET devuelve el PDF, no URL/clave Storage; recurso ajeno/inexistente/retirado da 404. DELETE retira lógicamente/audita, conserva objeto privado | [route](../../src/app/api/empleados/nominas/[id]/route.ts) |

GET incluye en `balance` el desglose `vacationEarned`, `vacationAnnual`, `holidayEarned`; `earned` y `annual` son los totales ordinarios más compensación ya generada por festivos trabajados. `available` y `annualRemaining` descuentan periodos disfrutados y reservados del saldo conjunto. Solo cuentan jornadas `worked && holiday`, desde el alta, del año consultado y hasta hoy; no se incrementa ningún contador persistido. [Fórmulas](../flows/employee-profile.md#cálculo-de-vacaciones).

PATCH usa unión discriminada `action`:

- `PROFILE`: `startDate` YYYY-MM-DD, `expectedUpdatedAt` obligatorio en la práctica si ya existe perfil.
- `DAY`: `date`, `schedule?`, `worked:boolean`, `holiday:boolean`, `holidayName?`, `notes?`, `expectedUpdatedAt` si existe la jornada.
- `VACATION`: `startsOn`, `endsOn`, `notes?`. Registra periodo, no solicitud.
- `CANCEL_VACATION`: `id`, que debe pertenecer al perfil objetivo y estar activo.

El empleado no puede llamar a ninguna mutación, aunque envíe su propio `userId` o cambie la UI. `BAKERY`/`OBRADOR` no dispone de este perfil en esta primera versión. Solo se gestionan perfiles cuyo usuario tenga rol EMPLOYEE.

Errores: 401 sin sesión, 403 permiso, 400 formato/regla inválida, 404 recurso, 409 versión/solapamiento/incompatibilidad, 503 migración/Storage no preparado, 502 descarga/subida externa fallida. No se exponen errores internos ni valores de conexión.

La API devuelve nombres de archivo y enlaces propios, nunca credenciales, rutas de objeto, contraseñas o información de otros empleados en la consulta personal. [Permisos compartidos](../../src/lib/employee-profile.ts), [HTTP](../../src/lib/employee-profile-http.ts).
