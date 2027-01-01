# Refuerzo de seguridad — despliegue por fases

## Auditoría posterior de catálogo — 31-12-2026

En revisión de solo lectura de `4bb15ca` y de la base configurada se detectan **41 tablas de `public` sin RLS y con grants efectivos a roles cliente**: 40 de aplicación y el historial de Prisma. Otras 15 conservan grants cliente con RLS habilitado; 11 tienen RLS sin esos grants. Las verificaciones anteriores de contadores/perfiles no acreditaban la cobertura de todo el esquema.

**Prioridad alta antes de comercializar:** revisar exposición Data API y consumidores, preparar/ensayar RLS y revocación de grants innecesarios, preservar acceso servidor y pedir autorización separada para aplicar. No se han cambiado permisos ni se han leído filas o probado accesos por HTTP; no se afirma una filtración. Detalle de permisos por tabla fuera de Git. [Auditoría y remediación propuesta](audits/database-and-product-2026-12-31.md#a-01--alta-grants-de-cliente-y-cobertura-rls).

La configuración local de rate limit resuelve `memory` por defecto, pero hay señales acumuladas de escritura en la tabla PostgreSQL. **No se deduce de ello qué despliegue las produjo ni que el backend esté actualmente apagado en producción.** Las notas de activación siguientes conservan la evidencia fechada anterior; confirmar variables por entorno antes de cambiar nada.

## Decisiones anteriores conservadas

Decisión del usuario (30-12-2026): conservar Auth.js y el repositorio público, reforzar primero, preparar responsables nominativos de RRHH **sin retirar accesos hasta confirmarlos**. No migrar automáticamente a Supabase Auth ni imponer MFA antes de preparar dispositivos y recuperación.

**Decisión posterior:** no añadir proveedores ni herramientas externas; usar solo la infraestructura Supabase existente para nuevas capacidades. Se retira el backend Redis preparado en `8907bb2`, que no se había activado, y se prepara PostgreSQL por la conexión Prisma actual. No es una migración de identidad a Supabase Auth. La operativa está en funcionamiento: las nuevas protecciones opcionales permanecen apagadas hasta validar y aprobar su activación.

**Estado tras autorización del 30-12-2026:** migración de contadores **aplicada y verificada en la base Supabase configurada**, con 44 migraciones completadas, 0 pendientes/fallidas y checksums correctos. Solo nueva tabla/índice/checks/RLS y registro Prisma; sin leer/modificar datos del negocio. Código/build/pruebas verificados; **sin push ni despliegue ejecutados**. Migrar no activa el backend ni cambia sesiones, claves o permisos RRHH.

## Estado real

| Medida | Implementación local | Activación externa / límite |
|---|---|---|
| Dependencias | Next/config 16.5.3, sharp 0.35.6, Zod 4.6.7, Vitest 4.1.12 y transitivas corregidas; lockfile versionado | Requiere desplegar el build nuevo. Audit es una instantánea, no certificación |
| Contraseñas nuevas | Mínimo 15 caracteres útiles, máximo 72 bytes UTF-8 y rechazo de patrones básicos; validación compartida UI/API | Las contraseñas actuales siguen funcionando. No se consultaron ni rotaron claves reales. Lista local, no comprobación de filtraciones globales |
| Sesiones | Cookie/JWT de 8 horas y corte absoluto desde login, sin prolongarlo por refrescos | Tokens previos sin timestamp reciben una ventana transitoria al renovar cookie, no una exención perpetua; no se cerraron sesiones masivamente. No es un control de inactividad en servidor |
| Origen de escrituras | `withAuth` y POST públicos propios de passkeys rechazan Origin ajeno y Sec-Fetch-Site cross-site | Se conserva compatibilidad sin Origin para clientes no navegador. No sustituye SameSite/CSRF de Auth.js |
| Límites de intentos | Backend PostgreSQL opcional, upsert atómico, expiración e índice; reutiliza Prisma/Supabase y falla cerrado si el backend elegido falla | Por defecto memoria con capacidad acotada. Migración aplicada/verificada; configuración productiva actual no certificada en la auditoría posterior, no inferirla de la local |
| Vinculación del login con passkey al navegador | Opt-in: challenge aleatorio con MAC y cookie privada, validado en verificación y canje, también dentro del proveedor Auth.js | `PASSKEY_BROWSER_BINDING=off` predeterminado conserva flujo actual. No exige registrar de nuevo credenciales ni modifica sesiones existentes; probar navegadores antes de activar |
| Nóminas | Permiso RRHH configurable independiente de horarios; sin consulta de metadatos cuando se deniega; descargas autorizadas generan auditoría | Modo por defecto `legacy`: no cambia responsables actuales. Activar `restricted` solo tras confirmar IDs |
| Auditoría de cuentas | Alta y cambio de contraseña con auditoría en la misma transacción; nunca contraseña/hash en el evento | No hay un panel nuevo de alertas ni se comprobó retención remota de logs |
| Prevención de regresiones | Dependabot para npm/Actions y workflow de audit con permisos de lectura, SHAs fijados, sin scripts de instalación ni secretos | Debe subirse a GitHub y comprobarse ejecución/protecciones de rama. No configura Secret Scanning por sí solo |

La primera fase (`8907bb2`) no cambió esquema. **Esta segunda fase incorpora una migración aditiva**: solo la tabla independiente `AuthenticationRateLimit`, sin modificar cuentas, claves, nóminas ni datos operativos. Se ensayó primero en PostgreSQL local desechable y después se aplicó por petición expresa en la base Supabase configurada. La aplicación no la consulta mientras el backend siga en memoria. No se han modificado variables de despliegue ni registros de negocio. El comentario inicial de la migración conserva su estado de preparación: no editar el archivo ya aplicado, ni siquiera para actualizar ese comentario.

La ventana transitoria del token anterior se fija en la evaluación y se persiste cuando Auth.js renueva la cookie. Una evaluación de sesión de solo lectura que no envía cookies no puede modificar el token del navegador: mientras no se renueve, sigue acotado por su expiración original. El timestamp persistido no se mueve con renovaciones posteriores. Estas garantías se contrastaron con el callback y el código instalado de Auth.js, no con sesiones reales.

**Evidencia de la primera fase (30-12-2026, `8907bb2`):** 1.433 pruebas aprobadas en 168 archivos, TypeScript, ESLint, validación Prisma y build de producción correctos; audit completo y producción sin avisos en esa instantánea. Redis se simuló y después se retiró por la nueva decisión. No confundir esa evidencia con una prueba PostgreSQL real de la segunda fase. [Resultados fechados](testing.md).

**Evidencia local (30-12-2026):** 1.455 pruebas aprobadas en 170 archivos, TypeScript, ESLint, Prisma y build correctos; audit completo y producción sin avisos en la instantánea anterior. Además, **9 pruebas SQL reales** en PostgreSQL 17.12 temporal mediante Docker existente, tras autorización: migración, adaptador Prisma, RLS/grants locales, caducidad, bloqueo, limpieza, locks y 32 peticiones simultáneas desde dos pools. Se detectó/corrigió un redondeo de TIMESTAMPTZ(3) al reiniciar ventanas. Contenedor y datos temporales retirados. No verifica Supabase remoto (usuario informó 17.6), su pooler/capacidad ni navegadores; ambos controles siguen apagados.

### Probar sin un tercer proyecto Supabase

El usuario alcanzó su cuota gratuita y eligió expresamente una prueba local. **No pausar/eliminar el proyecto del obrador ni contratar otro plan para esta comprobación.**

Con Docker Desktop ya abierto, desde la raíz:

```sh
pnpm test:postgres:local
```

El comando usa Docker **solo local** (rechaza daemon remoto), crea PostgreSQL oficial de la familia 17 en un proyecto aleatorio, limita el puerto a 127.0.0.1 y los datos a tmpfs. No instala herramientas ni lee `.env`; puede descargar la imagen oficial si no está en caché. Inyecta una conexión local efímera y vacía las variables de Storage. La configuración de tests rechaza destinos remotos, nombres de base no reservados y bases ya pobladas. No se usa un nuevo proyecto Supabase ni se conecta la aplicación real a esta base.

La suite aplica únicamente el SQL de contadores con roles cliente sintéticos, no las migraciones de negocio. La finalización normal/error intenta retirar únicamente su contenedor/red; los datos estaban en tmpfs. Una interrupción forzada del proceso/daemon puede requerir revisar el proyecto Docker temporal de esa ejecución. La imagen queda en caché y Docker Desktop puede seguir abierto. Informe y versión/digest quedan en el temporal privado indicado por el comando, no en Git.

`pnpm test:postgres` es la suite separada para el destino local explícito y protegido; no se ejecuta en la suite habitual ni en producción. La prueba local no implica autorización de despliegue ni activación.

### Publicación del código, separada de activar controles

1. La migración ya está aplicada **en la base configurada que se verificó**. Confirmar que el entorno de producción usa ese mismo destino; no se inspeccionaron variables de Vercel. Otros destinos requieren su propia comprobación/migración.
2. Subir el commit y desplegar manualmente cuando corresponda. En esta tarea no se ha hecho push ni se ha iniciado un despliegue.
3. Para conservar operativa, mantener los valores predeterminados: `AUTH_RATE_LIMIT_BACKEND=memory`, `PASSKEY_BROWSER_BINDING=off` y RRHH sin cambios hasta confirmar responsables. No cambiar AUTH_SECRET, contraseñas ni URLs para publicar este código.
4. Verificar login y navegación habitual. Activación de PostgreSQL, vinculación del navegador y RRHH son decisiones posteriores, no efectos de la migración.

## Activar límites distribuidos solo con Supabase

Variables **solo servidor**, sin añadir credenciales ni proveedor nuevos:

- `AUTH_RATE_LIMIT_BACKEND`: `memory` (predeterminado) o `postgres`.
- Se reutiliza `DATABASE_URL` por Prisma; no configurar Redis/Upstash ni endpoints REST nuevos. `redis` ya no es un modo admitido: un modo desconocido deniega, no contacta otro proveedor.

El backend usa un upsert atómico por clave, ventana fija con reloj PostgreSQL y contador saturado al límite + 1. Las claves contienen SHA-256 del identificador del límite, sin email/IP en claro; son seudónimas, no anónimas. La tabla no tiene relaciones de usuarios/negocio. RLS habilitado, sin políticas cliente; permisos PUBLIC/anon/authenticated revocados. No se exponen RPCs ni funciones SECURITY DEFINER.

Transacciones breves con espera de pool de 500 ms, lock de 500 ms, sentencia de 1 s y transacción de 2,5 s como límites configurados; no son una garantía de latencia de extremo a extremo. Limpieza oportunista indexada de hasta 100 filas caducadas con SKIP LOCKED, sin cron ni extensiones. En ausencia de tráfico no se elimina automáticamente el último remanente; la caducidad deja de contar el intento, no garantiza borrado puntual. Confirmar política de limpieza/retención antes de activar.

1. **Conservar `memory` en producción** y el flujo de contraseñas/passkeys actual.
2. Revisar la migración `20261230010000_add_authentication_rate_limits`, nueva y aislada. El ensayo local autorizado se repite con `pnpm test:postgres:local`, sin exigir otro proyecto Supabase. No usar la base en funcionamiento como laboratorio ni aplicar todas las migraciones a ciegas.
3. Verificar tabla/índice/checks/RLS y que el rol servidor puede usarla sin conceder acceso cliente. No cambiar identidades ni privilegios generales para resolver un error.
4. Probar con datos sintéticos la consulta real, paralelismo entre instancias, expiración, topes, limpieza, locks y caída/recuperación del backend. Los tests simulados no sustituyen esto.
5. Migración aplicada y verificada con autorización en la base configurada, manteniendo `memory`; otros destinos deben comprobarse por separado. Desplegar código compatible y comprobar operaciones habituales antes de elegir `postgres`.
6. Activar `postgres` de forma separada y observar errores de login, carga y esperas. Si surge incidencia, volver a `memory` y redesplegar sin borrar tabla ni tocar cuentas. Ese rollback recupera solo el límite local, no conserva contadores distribuidos.

Si PostgreSQL se elige y falla, se deniegan nuevos logins; no se degrada silenciosamente. **No activarlo durante plena operativa sin verificar disponibilidad y reversión.** Este limitador no es un WAF ni protege la base de todo ataque de volumen. Cada solicitud añade trabajo a la base; verificar capacidad antes de activar. El login no consulta usuarios ni crea contador de cuenta si el límite por dirección ya deniega. Verificar también que el proxy de confianza sanea cabeceras de dirección; no prueban por sí solas la IP.

## Activar vinculación del navegador en passkeys

`PASSKEY_BROWSER_BINDING=off` conserva el comportamiento actual. `required` genera challenges de 64 bytes: aleatoriedad y MAC vinculada a un token aleatorio de navegador. Reutiliza AUTH_SECRET/NEXTAUTH_SECRET, sin nuevos secretos, SDKs ni tablas. El token solo va en cookie HttpOnly/SameSite=Strict, host-only y Secure con prefijo `__Host-` en producción, nunca en JSON ni en base. La cookie dura 10 minutos; la expiración y consumo del desafío siguen controlados por la tabla actual (5 minutos, un uso).

La verificación, el canje y el proveedor Auth.js comprueban la vinculación; no basta con proteger solo la ruta propia. Con `off` no se emite esta cookie ni se exige; no se alteran contraseñas, passkeys registradas, sesiones ni MFA. Mantiene las credenciales antiguas, incluidos sus IDs y claves públicas; la prueba con SimpleWebAuthn real usa credenciales sintéticas.

Antes de activar: probar Safari/iOS, Chrome/Android y escritorio, cookies, varias pestañas, cancelar/reintentar, passkey y contraseña alternativa, y canje de Auth.js con cabeceras reales. Activar coherentemente en todas las instancias; dejar terminar intentos en curso o esperar el TTL de 5 minutos. Cambiar a `required` a mitad de una autenticación antigua puede obligar a repetir ese intento, aunque no revoca la cuenta ni su sesión. Reversión: `off` y redespliegue. No habilitado en esta entrega.

El email opcional de opciones se normaliza como el login y su respuesta satisfactoria no se cachea. La eliminación de enumeración/listado de credenciales sigue pendiente: no se retira el flujo sin email hasta verificar compatibilidad con autenticadores antiguos no descubribles.

## Activar responsables RRHH

1. Confirmar por un canal administrativo quién necesita leer/gestionar nóminas; cuentas individuales, no compartidas.
2. Obtener sus IDs mediante el directorio administrativo autorizado, no por informes masivos ni copiando datos personales a esta guía.
3. Configurar `PAYROLL_MANAGER_USER_IDS` como lista separada por comas y `PAYROLL_ACCESS_MODE=restricted`. Ambos son solo servidor.
4. Probar con dos responsables y un gestor de horarios no autorizado: propio/ajeno, listado, subida, retirada y descarga. Comprobar también acceso del empleado a sus PDFs.
5. Desplegar y comprobar sin nóminas reales de ejemplo. No activar con lista vacía por error: en modo restringido nadie es gestor por defecto, ni ADMIN.

Solo cuentas ADMIN/PARTNER nominadas son gestores de nóminas; incluir un EMPLOYEE o BAKERY en la lista no le concede lectura de compañeros. Ambos roles conservan consulta propia. La incorporación completa de Obrador no cambia responsables ni activa esta restricción. Modo desconocido falla cerrado. Por defecto `legacy` mantiene ADMIN/PARTNER hasta la aprobación expresa de la lista; **tener el código no significa haber aplicado la restricción**.

GET del perfil devuelve `payrollAccess: {read, manage}`. Si `read=false`, el servicio no consulta las nóminas; no descarga datos de todos para ocultarlos en el navegador. Horarios/jornadas/vacaciones mantienen su autorización existente.

## Auditoría y origen

- `USUARIO_CREADO`: actor, usuario objetivo y rol; sin credenciales.
- `USUARIO_PASSWORD_CAMBIADO`: actor/objetivo, sin secreto ni hash.
- `EMPLOYEE_PAYSLIP_SERVED`: actor, empleado e ID del documento después de obtener el PDF y antes de responder. Indica entrega preparada, **no prueba que el navegador lo haya guardado o abierto**. Si no puede registrarse, no se envía el PDF.

Estos eventos contienen datos personales: limitar lectores y retención, evitar exportación indiscriminada. Una descarga deja de ser un GET estrictamente sin escritura: crea auditoría.

`NEXTAUTH_URL` debe ser el origen correcto de cada despliegue. Preview debe tener origen y datos aislados; no reutilizar configuración de producción para permitir escrituras desde previews arbitrarias. `Origin`/`Sec-Fetch-Site` no reemplazan la autenticación ni la autorización por recurso.

## Pendientes que esta fase no completa

- **MFA exigible y reautenticación de operaciones sensibles:** no se han impuesto. Las passkeys siguen siendo una alternativa a la contraseña. Antes de exigirlas: compatibilidad de dispositivos, enrolamiento individual, acceso del administrador, al menos un método de recuperación verificado y pruebas de pérdida de dispositivo. No llamar MFA obligatorio a un botón opcional de Face ID.
- **Invitaciones y recuperación:** el alta manual continúa, con política reforzada. Diseñar invitación de un solo uso, caducidad, verificación de identidad, canal de correo y recuperación antes de sustituir el alta. No crear un registro público.
- **Passkeys:** vinculación de navegador preparada, no activada ni comprobada en navegadores reales; reducir enumeración en una fase específica preservando autenticadores antiguos.
- **Cuentas de infraestructura:** confirmar MFA, mínimos permisos y recuperación de GitHub, Vercel, Supabase y correo. No se han inspeccionado/cambiado estos paneles.
- **Runtime:** revisar parches de Node en desarrollo y despliegue, no solo npm. El workflow usa Node 22 con parche vigente; no se ha actualizado la instalación local ni verificado el runtime remoto.
- **Monitorización y copias:** configurar alertas, copias, protección de previews y ensayo de restauración con datos de prueba. No declarar copias verificadas sin restaurarlas.
- **Protección de datos:** validar con asesoría la base jurídica, información al trabajador, registro del tratamiento, encargados/subencargados, ubicaciones/transferencias, conservación y respuesta a brechas. No se firman contratos ni se garantiza cumplimiento legal desde código.

## Lista organizativa para completar fuera del repositorio

No anotar nombres de empleados, IDs de cuentas reales, secretos ni nóminas en un repositorio público.

- [ ] Responsable interno y personas con necesidad de acceso confirmados.
- [ ] Información al empleado y registro de actividades revisados con asesoría.
- [ ] Contratos/ubicaciones/transferencias de proveedores comprobados.
- [ ] Política de conservación aprobada para documentos activos, retirados, auditoría y backups.
- [ ] Recuperación de acceso y restauración probadas.
- [ ] Procedimiento de incidentes: detectar, contener, documentar, evaluar riesgo y, cuando proceda, notificar sin dilación y dentro del plazo aplicable de 72 horas desde constancia.

No hay borrado automático de PDFs ni de sus copias: no debe programarse sin una política aprobada que respete obligaciones laborales/fiscales. Estas listas son trabajo pendiente, no evidencia de cumplimiento.

[Acceso](flows/access.md) · [Perfil laboral](flows/employee-profile.md) · [Configuración](configuration.md) · [Pruebas](testing.md).
