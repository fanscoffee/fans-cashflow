# Refuerzo de seguridad — despliegue por fases

Decisión del usuario (30-12-2026): conservar Auth.js y el repositorio público, reforzar primero, preparar responsables nominativos de RRHH **sin retirar accesos hasta confirmarlos**. No migrar automáticamente a Supabase Auth ni imponer MFA antes de preparar dispositivos y recuperación.

## Estado real

| Medida | Implementación local | Activación externa / límite |
|---|---|---|
| Dependencias | Next/config 16.5.3, sharp 0.35.6, Zod 4.6.7, Vitest 4.1.12 y transitivas corregidas; lockfile versionado | Requiere desplegar el build nuevo. Audit es una instantánea, no certificación |
| Contraseñas nuevas | Mínimo 15 caracteres útiles, máximo 72 bytes UTF-8 y rechazo de patrones básicos; validación compartida UI/API | Las contraseñas actuales siguen funcionando. No se consultaron ni rotaron claves reales. Lista local, no comprobación de filtraciones globales |
| Sesiones | Cookie/JWT de 8 horas y corte absoluto desde login, sin prolongarlo por refrescos | Tokens previos sin timestamp reciben una ventana transitoria al renovar cookie, no una exención perpetua; no se cerraron sesiones masivamente. No es un control de inactividad en servidor |
| Origen de escrituras | `withAuth` y POST públicos propios de passkeys rechazan Origin ajeno y Sec-Fetch-Site cross-site | Se conserva compatibilidad sin Origin para clientes no navegador. No sustituye SameSite/CSRF de Auth.js |
| Límites de intentos | Backend Redis REST opcional, contador/TTL atómicos y timeout; falla cerrado si Redis está elegido pero falla | Por defecto sigue memoria con capacidad acotada. Redis **no está provisionado/activado** ni se verificó un borde real |
| Nóminas | Permiso RRHH configurable independiente de horarios; sin consulta de metadatos cuando se deniega; descargas autorizadas generan auditoría | Modo por defecto `legacy`: no cambia responsables actuales. Activar `restricted` solo tras confirmar IDs |
| Auditoría de cuentas | Alta y cambio de contraseña con auditoría en la misma transacción; nunca contraseña/hash en el evento | No hay un panel nuevo de alertas ni se comprobó retención remota de logs |
| Prevención de regresiones | Dependabot para npm/Actions y workflow de audit con permisos de lectura, SHAs fijados, sin scripts de instalación ni secretos | Debe subirse a GitHub y comprobarse ejecución/protecciones de rama. No configura Secret Scanning por sí solo |

No se ejecutaron migraciones, consultas/mutaciones de datos reales ni cambios en Vercel/Supabase/GitHub. Las nuevas capacidades no requieren cambios de esquema.

La ventana transitoria del token anterior se fija en la evaluación y se persiste cuando Auth.js renueva la cookie. Una evaluación de sesión de solo lectura que no envía cookies no puede modificar el token del navegador: mientras no se renueve, sigue acotado por su expiración original. El timestamp persistido no se mueve con renovaciones posteriores. Estas garantías se contrastaron con el callback y el código instalado de Auth.js, no con sesiones reales.

**Evidencia local (30-12-2026):** 1.433 pruebas aprobadas en 168 archivos, TypeScript, ESLint, validación Prisma y build de producción correctos; `pnpm audit` completo y `--prod` devuelven 0 avisos. Pruebas con servicios reales aislados y Redis/Storage simulados. Sin E2E, servicio Redis real ni verificación remota. [Detalle](testing.md#refuerzo-de-seguridad-por-fases).

## Activar límites distribuidos

Variables **solo servidor**, en el gestor de secretos del entorno correspondiente:

- `AUTH_RATE_LIMIT_BACKEND`: `memory` (predeterminado) o `redis`.
- `AUTH_RATE_LIMIT_REDIS_URL`: endpoint REST HTTPS del servicio Redis compatible, sin redirecciones.
- `AUTH_RATE_LIMIT_REDIS_TOKEN`: token servidor limitado a las operaciones necesarias, nunca `NEXT_PUBLIC_`.

El backend usa EVAL con INCR/PEXPIRE/PTTL en una operación atómica. Las claves contienen SHA-256 del identificador de límite; son seudónimas, no anónimas. Verificar ubicación, contrato, permisos, TTL y disponibilidad del servicio. No crea una suscripción ni un servicio facturable automáticamente. No copiar tokens al chat, repositorio o logs.

Probar primero en staging con cuentas sintéticas: bloqueo por cuenta e IP, varias instancias, expiración, caída de Redis y recuperación. Si Redis está seleccionado, una caída bloquea nuevos logins en vez de eliminar la protección. Preparar monitorización y procedimiento operativo antes de activarlo. Verificar que el proxy de confianza sanea las cabeceras de dirección; las cabeceras recibidas no prueban por sí solas la IP.

## Activar responsables RRHH

1. Confirmar por un canal administrativo quién necesita leer/gestionar nóminas; cuentas individuales, no compartidas.
2. Obtener sus IDs mediante el directorio administrativo autorizado, no por informes masivos ni copiando datos personales a esta guía.
3. Configurar `PAYROLL_MANAGER_USER_IDS` como lista separada por comas y `PAYROLL_ACCESS_MODE=restricted`. Ambos son solo servidor.
4. Probar con dos responsables y un gestor de horarios no autorizado: propio/ajeno, listado, subida, retirada y descarga. Comprobar también acceso del empleado a sus PDFs.
5. Desplegar y comprobar sin nóminas reales de ejemplo. No activar con lista vacía por error: en modo restringido nadie es gestor por defecto, ni ADMIN.

Solo cuentas ADMIN/PARTNER nominadas son gestores de nóminas; incluir un EMPLOYEE en la lista no le concede lectura de compañeros. El empleado conserva consulta propia. Modo desconocido falla cerrado. Por defecto `legacy` mantiene ADMIN/PARTNER hasta la aprobación expresa de la lista; **tener el código no significa haber aplicado la restricción**.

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
- **Passkeys:** reducir la enumeración y revisar la vinculación del canje con el navegador en una fase específica, preservando credenciales antiguas y verificando navegadores reales.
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
