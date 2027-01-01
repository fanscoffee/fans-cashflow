# Retirada gradual de tablas — plan de ejecución

**01-01-2027 · PaymentApproval retirada y verificada con autorización, 14:44:40 UTC.** 65 modelos y **48 migraciones completas, 0 pendientes/sin resolver** en Supabase. Se conserva un intento fallido como revertido; no se borra historial ni se modifican las 47 anteriores. Producción mantiene A1 compatible (`8926c01`); esquema/migración definitiva publicados en `juan` (`a10038e`), sin fusionar main. Continúa la [revisión de candidatas](priority-table-retirement-2026-12-31.md); las secciones de «paquete inactivo»/«bloqueo» describen fases anteriores.

## Alcance actual

Se ha retirado exclusivamente **`PaymentApproval`**, sin modificar las otras candidatas ni filas de negocio:

- [GET de detalle](../../src/app/api/pagos/[id]/route.ts) deja de incluir la relación de aprobaciones y entrega **`approvals: []`** explícitamente.
- Conserva todas las demás propiedades y relaciones consultadas, campos históricos de exceso y controles de sesión/EXECUTE por entidad.
- No cambia PATCH de anulación, pagos, aplicaciones, movimientos, saldos, auditoría o reglas de anticipos.
- Se retiran dos mocks de escritura de aprobaciones que ya no tenían consumidor. Modelo, dos relaciones Prisma y **tabla real ya retirados**.
- La retirada protegida es la migración 48, ya completa en este destino. Build solo genera cliente. Otros destinos requieren sus propias comprobaciones/habilitación antes del DDL.

**No desplegar suponiendo que la tabla sigue vacía.** El cero del 31-12-2026 es una instantánea. Antes de activar la respuesta vacía hay que confirmar de nuevo, con autorización, que no hay aprobaciones ni escritores/consumidores externos. Si aparecen registros, **detener la retirada y preservar su consulta**; no ocultarlos con la nueva respuesta.

Esta primera entrega no incluye nueva consulta de Supabase, autorización de despliegue o modificación de datos.

## Entregas y puntos de parada

| Fase | Trabajo | Estado | Condición para avanzar |
|---|---|---|---|
| A1 | Quitar lectura runtime de PaymentApproval, respuesta compatible y regresiones | **Publicada a origin/juan en `d850dc5`** | Verificar despliegue, no deducirlo del push |
| A2 | Revalidar vaciedad, consumidores y despliegue compatible | **Alias/SHA confirmado por captura Current Production y usuario confirma solo dominio habitual** | Límites: no auditoría independiente de cada despliegue antiguo ni detalle con sesión real; 401 remoto verificado |
| A3 | Preparar modelo/migración protegida y recuperación; ensayo SQL local | **Publicada en juan `a10038e`, 65 modelos/48 migraciones, cliente/tests/build correctos** | Llevar esquema/migración a main por el flujo de revisión habitual; no se fusiona implícitamente |
| A4 | Aplicar solo retirada de PaymentApproval y verificar | **Aplicada/verificada, 48 completas y sin pendientes/sin resolver; intento fallido conservado como revertido** | No editar SQL/checksums aplicados ni ampliar autorización a otras candidatas |
| B | AuthorizationParameter: retirar PARAMETRO conservando GET/POST REGLA y matriz de anticipos | **Pendiente** | Compatibilidad y ensayos propios antes de su DDL |
| C | RecurringContract y contractId, conservando el justificante «Contrato» | **Pendiente de decisión funcional** | Confirmar descarte de recurrencia, compatibilidad de altas/lecturas y ausencia de vínculos |

Cada fase de código y cada aplicación SQL tienen su propia revisión. No agrupar los tres DROP ni aplicar cambios de permisos/RLS incidentalmente.

### A2 · Desplegar la compatibilidad, no borrar

Antes de tocar el despliegue:

- [x] Autorizar los recuentos y verificar destino runtime/CLI/Storage.
- [x] Confirmar cero filas de PaymentApproval con un rol que no las oculte por RLS; revisar dependencias. El usuario confirma que solo esta aplicación utiliza la base; no es una auditoría técnica de servicios externos.
- [ ] Si existen filas o consumidores que necesitan sus valores, parar y decidir conservación/consulta antes de publicar A1.
- [x] Publicar solo el código compatible, sin migración; mantener la tabla. Commit `d850dc5`, push y referencia remota verificados.
- [ ] Verificar el detalle con permisos autorizados y denegación sin sesión/EXECUTE, sin registrar pagos de prueba reales.
- [ ] Identificar servidores, trabajos y versiones antiguas; no dar por hecho que un despliegue elimina todos los procesos anteriores.

**Cierre operativo posterior:** captura del detalle de Vercel confirma Ready/Latest, Production/Current, dominio habitual y fuente `main`/`8926c01`. Usuario confirma no usar Preview antiguas ni aplicaciones locales conectadas a esta base. Es evidencia visual y declaración operativa, no una inspección independiente de todas las instancias. El listado de Obrador carga vacío; el detalle autorizado no se prueba con registros reales. Tras aplicar se verifica **401 sin sesión** en el endpoint de detalle, sin ID real ni filas de negocio.

La respuesta `approvals: []` **no es evidencia de vaciedad**, porque ya no consulta la tabla. El recuento debe hacerse independientemente.

### Evidencia de preflight A2

En la continuación autorizada del **01-01-2027**, resultado registrado a las **23:39:26 UTC del 31-12-2026** —00:39:26 del 01-01-2027 en Europe/Madrid—:

- **PaymentApproval: 0 filas exactas**; dos conexiones runtime/CLI al mismo proyecto/base que Storage, TLS verificado y transacciones REPEATABLE READ READ ONLY con timeouts. Conteo no filtrado por RLS, sin devolver contenido individual.
- **47 migraciones completas, 0 pendientes, checksums correctos**, sin migraciones sin resolver.
- Dos FKs salientes validadas hacia Payment y User; ninguna entrante. Ocho entradas de dependencia, todas de objetos propios/internos: defaults, índice, PK/FKs, TOAST y tipos de fila/array.
- Sin rutinas/triggers propios coincidentes ni pertenencia a publicaciones. `cron.job` ausente. El catálogo no prueba ausencia de SQL dinámico/automatizaciones externas.
- Código local sin lector/escritor de la relación; `approvals` queda como campo JSON de compatibilidad. Sin referencias a la tabla en los scripts actuales; no hay directorios locales `.vercel` o `supabase/functions` ni workflow de despliegue localizado. `build`/`postinstall` generan cliente, no aplican migraciones; solo se localiza el workflow de auditoría de dependencias.
- **El usuario confirma «Solo esta aplicación»** al preguntar por otras apps, scripts externos, Make/n8n o Edge Functions. Es una declaración operativa, distinta de una inspección remota.
- La integración de despliegue y versión efectiva no se han certificado; un push puede disparar un despliegue fuera de este repositorio. La declaración de consumidores no autoriza commit/push/despliegue o DROP.

**Autorización posterior expresa:** el usuario elige **«Commit y push a juan»** para guardar la auditoría/documentación y la compatibilidad A1, informado de que puede activar despliegue automático. Esa autorización no incluye ninguna migración o borrado. Se repiten **1.724 pruebas en 180 archivos**, TypeScript y ESLint correctos antes de publicar; build correcto de A1 sin cambios funcionales posteriores. Rama destino `origin/juan`; registrar el resultado de publicación/verificación por separado, sin deducir despliegue de un push exitoso.

Informe privado `payment-approval-preflight-private.json` y script `audit-payment-approval-preflight.cjs` en el temporal aprobado. Incluye huella del handler local para asociar la comprobación al código pendiente, no al HEAD sin esos cambios. Grants cliente/RLS sin modificar; su revisión de seguridad sigue separada. No se consultaron las otras tablas candidatas ni filas financieras en esta continuación.

Preflight no bloquea escrituras futuras. Repetir si cambia el destino/código, aparecen consumidores/registros o se difiere la publicación; tras desplegar, verificar versión y operativa antes de A3/A4.

### Publicación Git y comprobación del despliegue

La auditoría y A1 se guardaron/subieron con autorización en **`d850dc52ecb5bcd079ee6bf8363f27fea43fa543`**; referencia `origin/juan` y árbol limpio verificados al publicar. Sin SQL aplicado.

En la continuación del 01-01-2027 se consultó el estado asociado a ese commit en GitHub: **Vercel seguía `pending` («deploying your app»)**, auditoría de dependencias en curso y comentario de preview correcto. No había un registro de deployment con entorno confirmado en la API consultada. No se afirma despliegue finalizado, promoción a producción ni drenaje de servidores antiguos.

**Comprobación posterior al preparar el paquete:** el estado Vercel de `d850dc5` y la auditoría pasan a **success**. GitHub registra deployment `8997463272`, entorno **Preview**, `production=false`. Se confirma ese despliegue de vista previa, **no la promoción a producción**, su alias o el drenaje de procesos antiguos. No se envían peticiones a rutas de negocio reales.

**Confirmación posterior de main:** el usuario informa de que los cambios ya están en main. Se contrasta mediante GitHub: main apunta a **`8926c015058b6dccb8401d66e8ddcab40b031181`**, contiene `d850dc5` (6 commits por delante, ninguno por detrás y sin diferencia de archivos); el handler remoto conserva `approvals: []` sin include legacy. El esquema remoto mantiene 66 modelos/PaymentApproval y 47 migraciones.

Vercel y la auditoría del SHA de main tienen estado **success**. Deployment **`9005191861`**, etiqueta **Production**, estado de deployment **success** («Deployment has completed»), publicado el **01-01-2027 a las 12:51:32 UTC**. La integración devuelve a la vez `production_environment=false`: se registra esa discrepancia sin sustituir la etiqueta/estado ni deducir alias, tráfico efectivo o drenaje. Se confirma código e información de despliegue; no se consultan rutas de negocio, sesiones o datos reales.

Que esté en main/desplegado **no autoriza una migración ni el DROP**. El paquete local sigue sin promover; falta la comprobación final del destino/copia y autorización explícita de aplicación.

### A3/A4 · Preparar y aplicar la retirada física

La fase inicial permitió solo un **ensayo local inactivo** mientras A2 no estaba cerrada. La autorización posterior permite preparar/publicar la retirada definitiva, **no aplicarla antes de cerrar las condiciones operativas**. El incremento formal debe:

1. Retirar `PaymentApproval`, `Payment.approvals` y `User.paymentApprovals` del esquema local; regenerar cliente. No retirar campos de exceso de `Payment`.
2. Crear una migración nueva; conservar inmutables las 47 anteriores. No dejar un DROP pendiente de aplicación automática en esta fase A1.
3. Ensayar en PostgreSQL desechable local con datos sintéticos: tabla vacía, tabla con filas, dependencias inesperadas, bloqueos/timeouts, rollback de error y funcionamiento con esquema anterior/nuevo.
4. Usar transacción explícita y bloqueo que impida nuevas escrituras durante la comprobación/borrado. Verificar vaciedad **después de obtener el bloqueo**, no solo en un preflight.
5. Abortar ante filas, dependencias o bloqueo prolongado; sin `CASCADE` ni borrado de registros para hacer pasar el control.
6. Aplicar solo con autorización y recuperación revisada; contrastar historial/checksum, esquema, acceso y operativa autorizada.

Estos pasos no son una migración aplicada. No usar `db push` o DROP manual desde Studio como atajo.

### Ensayo local del borrador inactivo

Se añade [`prisma/planned-retirements/payment-approval/retire.sql`](../../prisma/planned-retirements/payment-approval/retire.sql), **fuera de `prisma/migrations`**, con [límites y reproducción](../../prisma/planned-retirements/payment-approval/README.md). Ni esquema principal ni relaciones/modelos se retiran en esta continuación; siguen **66 modelos y 47 migraciones activas**.

El SQL exige habilitación explícita y utiliza READ COMMITTED para que las comprobaciones posteriores al bloqueo no reutilicen un snapshot antiguo de una sesión configurada como REPEATABLE READ. Toma ACCESS EXCLUSIVE antes de comprobar filas, pone `row_security=off` para fallar si el rol solo vería una parte, valida el contrato de columnas/default/FKs/índices, rechaza comportamientos propios y utiliza RESTRICT. Timeouts: 2 s de bloqueo y 15 s por sentencia. Ningún DELETE/TRUNCATE ni retirada en cascada.

**27 pruebas SQL reales correctas en PostgreSQL 17.12 local: 18 nuevas de retirada y 9 de seguridad anteriores**, sin datos reales. Fixture mínima de Payment/User/aplicaciones/movimientos, lectura Prisma escalar antes/después, rechazo ante registros incluso posteriores a un preflight, vistas/FKs externas, rutinas textuales, cambios de columnas/tipos/default/FKs/índices, RLS que oculta filas, lock_timeout con escritura pendiente, snapshot de sesión y tabla ausente. Fallo inyectado después de DROP demuestra rollback de tabla/índices **dentro de la transacción**; no una restauración tras COMMIT.

**1.728 pruebas habituales en 181 archivos**, TypeScript y ESLint correctos. Cuatro comprobaciones estáticas nuevas aseguran que el borrador sigue fuera del circuito activo y el modelo se conserva. Suite habitual y SQL ejecutadas por separado; contenedor/red/datos tmpfs retirados.

No hay nueva consulta/escritura Supabase, promoción a migración, cambio del cliente Prisma, commit/push o despliegue de este borrador. **Pendiente:** comprobar A2, recuperación/copia tras COMMIT, ensayo del esquema completo/cliente sin modelo y autorización separada para A4. El borrador no sustituye ninguno de esos pasos.

### Paquete completo y recuperación preparados

Por petición posterior de preparar la migración sin aplicarla:

- Se conserva `retire.sql` inactivo y se añaden generadores puros del **candidato de esquema** y de la **migración compensatoria**. No escriben el esquema principal ni activan migraciones; fallan si el contrato de entrada cambió.
- El ensayo nuevo reproduce las **47 migraciones reales con Prisma** en una base local separada dentro del contenedor desechable, sin cargar `.env`. Comprueba todos los checksums y crea solo una cadena financiera sintética.
- El diff de Prisma entre esquema actual y candidato de 65 modelos solo contiene retirada de PaymentApproval y sus FKs. El esquema/cliente principal sigue intacto; no se ha compilado/desplegado la aplicación con el cliente de 65 modelos.
- Copia con `pg_dump --schema-only` de la tabla vacía y huella SHA-256 privada; prueba de restauración mediante `psql --single-transaction`, con igualdad de columnas/defaults, PK/FKs, índices, owner, RLS/grants y detalle completo del pago. La copia sintética no sirve para producción.
- En una copia privada de las migraciones, **Prisma aplica y registra la retirada como 48 y la recuperación como 49**. Recupera tras COMMIT sin editar historial anterior; conserva pagos, campos históricos, aplicaciones y movimientos. Restaurar sobre una tabla existente falla sin sobreescribirla, y retirar con filas sigue bloqueado.
- La compensatoria hace locales los SET del dump y el search_path para que el registro de Prisma no quede roto después del COMMIT; mantiene timeouts y exige marca de recuperación separada. Un primer ensayo detectó precisamente P1014 al heredar search_path vacío del dump, corregido y repetido con éxito.

**Resultado actual:** **32 pruebas SQL reales correctas en 3 archivos** —18 de retirada, 5 de paquete y 9 previas—; **1.732 habituales en 181 archivos**, TypeScript y ESLint correctos. Base auxiliar, contenedor, red y datos tmpfs retirados.

Artefactos privados: `payment-approval-package-Iwlc9u/` (copia, candidato, diff, logs/checksums/resultados), `postgres-security-VjxS2U/vitest.json` y `payment-approval-package-vitest.json`. No hay cambios en Supabase, migraciones activas, esquema/cliente principal, commit/push o nuevo despliegue.

**Bloqueo de aplicación real en esta fase:** la evidencia de main/Production posterior resuelve la limitación previa de solo Preview a nivel de código/metadata, no certifica operativa autenticada o drenaje. El seguimiento siguiente completa preflight, copia y cliente candidato; sigue siendo necesaria autorización separada de A4. El paquete **no está autorizado para ejecutarse en Supabase**.

### Preflight renovado, copia real y cliente candidato

Por «Sigue con los pasos», se continúa con lecturas remotas y ensayos locales, **sin interpretar autorización de DROP/publicación**:

- **01-01-2027 13:14:16 UTC:** PaymentApproval sigue en **0 filas exactas** por runtime/CLI al mismo proyecto/base configurados, TLS verificado y READ ONLY sin filtrado RLS. PostgreSQL remoto 17.6; **47 migraciones correctas, ninguna pendiente y checksums coincidentes**. Dos FKs propias validadas, ninguna entrante; ocho dependencias internas, sin rutinas/triggers/publicaciones coincidentes ni cron instalado. No se devuelven registros individuales ni se reconsultan otras candidatas.
- **13:16:07 UTC:** copia real `pg_dump --schema-only` de esta única tabla vacía, propietario/grants y catálogo, con huellas SHA-256 privadas. Conexión de sesión/directa del proyecto configurado, `sslmode=verify-full` y `default_transaction_read_only=on`, timeouts; conteos antes/después en cero y catálogo estable. No es copia de toda la base ni de datos de negocio.
- **13:17:49 UTC:** se reproducen las 47 migraciones en PostgreSQL 17.12 local desechable **sin red ni puertos publicados**. Se restaura primero el dump real con `psql --single-transaction`, después el SQL compensatorio generado desde él: igualdad de columnas/defaults, constraints/FKs/índices, propietario, RLS/grants/políticas y triggers. Roles locales de referencia sin login, sin copiar contraseñas; contenedor/datos tmpfs retirados. Este ensayo real usa psql; el registro compensatorio mediante Prisma se había ensayado con copia sintética en la fase anterior.
- Se genera el cliente de **65 modelos** en una copia privada de `src`, fixtures y configuración TypeScript, sin `.env`, con URLs locales inoperantes. **`prisma generate` y `tsc --noEmit --incremental false` correctos**, sin modificar esquema/cliente principales (huellas antes/después coinciden). No se repiten build ni suite completa; se excluye el arnés SQL legacy fuera de `src`. Primer intento omitió fixtures de Cupones; corregida la copia, sin modificar la aplicación.

Artefactos privados en temporal aprobado: `payment-approval-final-preflight-private.json`, `payment-approval-live-backup-7cH8tE/` (dump, SQL compensatorio, catálogo, manifest y verificación) y `payment-approval-candidate-check-private.json`/workspace `payment-approval-candidate-workspace-A7Mgqv/`. No guardar en Git ni publicar estas copias reales. Son archivos locales temporales, **no un backup remoto duradero**; verificar disponibilidad/huellas y volver a obtenerlos si dejan de ser válidos antes de aplicar.

**Pendiente:** comprobar operativa con sesión/permisos reales y destino/versión efectiva/procesos antiguos; no existe evidencia de esa comprobación en esta sesión. Después, autorización separada para promover/publicar/aplicar solo PaymentApproval; volver a validar vaciedad bajo bloqueo y abortar si aparecen filas/dependencias/cambios. Supabase conserva tabla, datos, permisos y las 47 migraciones; sin nuevos commit/push/despliegues.

**Comprobación visual posterior aportada por el usuario:** confirma «Carga, pero no hay pagos» y comparte captura de `/admin/pagos` en el dominio habitual, entidad **Obrador** seleccionada: interfaz renderizada, 0 gastos pendientes/0 pagos recientes y estado «No hay documentos pendientes de pago», sin error visible. Es evidencia visual parcial de la pantalla/listado de esa entidad, no una prueba del detalle de pago, de las demás entidades, de ausencia global de registros, de permisos denegados ni de la versión SHA/procesos antiguos. No se crean pagos de prueba ni se deduce autorización de borrado de la captura.

**Publicación separada autorizada:** el usuario elige **«Sí, guardar y subir»** para commit/push del paquete inactivo/pruebas/documentación a `juan`, informado de posible despliegue automático y de que no aplicará SQL ni borrará nada. La copia real y sus artefactos privados quedan fuera de Git. Antes de publicar: **1.732 pruebas habituales en 181 archivos y 32 SQL en 3 archivos correctas**, TypeScript/ESLint correctos; contenedor sintético retirado. Esquema/cliente principales y las 47 migraciones intactos, sin build nuevo. Autorización no equivale a push/deployment realizado ni amplía A4; comprobar resultados por separado.

### Retirada definitiva autorizada y bloqueo de aplicación

El paquete inactivo se publicó efectivamente en **`b8b601e3ee2dbd6fd13b15b7eddc710b0b68befb`**, remoto `juan` coincidente y árbol limpio. Al continuar, GitHub/Vercel confirman **Preview/success** (deployment `9005837841`); main sigue en `8926c01`, Production/success. No se ha fusionado main ni cambiado la base con ese push.

Tras explicar el alcance, el usuario elige **«Sí, autorizar esta retirada»**: preparar/publicar en `juan` el código y migración definitiva y aplicar **solo PaymentApproval cuando se hayan verificado las condiciones previas**, parando ante bloqueos. No incluye las otras candidatas ni cambios incidentales de permisos.

- Preflight renovado **13:46:36 UTC**: 0 filas por runtime/CLI READ ONLY/TLS, mismo destino configurado, 47 migraciones correctas, ninguna pendiente y sin dependencias externas localizadas.
- Copia real renovada **13:46:49 UTC**, vaciedad/catálogo estables y restauración local de dump/compensatoria correctas. Copia adicional privada persistente en `~/.local/share/fans-cashflow/recovery/PaymentApproval-20270101-*`, directorio 0700/archivos 0600; ubicación exacta privada en `payment-approval-persistent-backup-location.json`. No remoto, no Git, no contraseñas ni filas de negocio. La copia anterior temporal no es el único soporte.
- Cambio definitivo: elimina únicamente el modelo/dos relaciones, regenera cliente (**65 modelos**) y añade `20270101000000_retire_payment_approval` como **48.ª migración versionada**, idéntica a la fuente protegida. Las 47 anteriores intactas. El GET solo actualiza su comentario; sigue `approvals: []`, sin cambio de contrato/permisos/históricos.
- Regresiones adaptadas al esquema sin modelo: fixture legacy solo de pruebas, reproducción de las 47 migraciones originales, detalle completo con cliente actual antes/después, retirada versionada 48 y recuperación compensatoria 49 solo local. **32 SQL/3 archivos, 1.732 habituales/181**, TypeScript/ESLint y **build Next 16.5.3 correctos** con DB local inoperante/Storage vacío. Sin SQL remoto aplicado. Informes `postgres-security-QBqB0f/vitest.json` y `payment-approval-active-vitest.json`.

**Bloqueo de aplicación:** `/login` en el dominio habitual responde HTTP 200; el deployment inmutable etiquetado Production redirige a protección SSO. Sin intentar eludirla. No hay CLI, token o conexión de gestión Vercel configurados en este entorno: no se certifica alias→deployment/SHA ni drenaje/versiones antiguas con los datos públicos disponibles. La captura del listado de Obrador no verifica el detalle ni esa relación. **No se ejecuta `migrate deploy` en Supabase mientras falte esta comprobación**, aunque la retirada ya esté autorizada condicionalmente.

La migración ya está en la ruta activa: un `migrate deploy` sin la marca fallará y puede dejar registro fallido en Prisma aunque la transacción DDL revierta. No usarlo como preflight, no configurar la marca permanentemente ni alterar historial para ocultar fallos. `build`/`postinstall` no aplican SQL. Revisar la evidencia de Vercel (alias actual/versiones antiguas), renovar vaciedad/copia si procede y solo entonces aplicar/verificar 48 sin SQL manual desde Studio.

### Aplicación completada, incidencia y resolución conservada

1. **Cierre del bloqueo:** el usuario aporta captura de Vercel con **Ready/Latest, Production/Current**, dominio `caja.fanscoffee.es`, alias main y deployment `fans-cashflow-lv5vjkg45-…`, fuente **main `8926c01`**. Confirma después **«Sí, solo el dominio habitual»**, sin Preview antiguas ni apps locales con esta base. GitHub vuelve a confirmar ese SHA y el handler compatible (`approvals: []`, sin include legacy). No se promueve `a10038e` a producción ni se audita técnicamente cada deployment antiguo.
2. Preflight READ ONLY/TLS renovado: **0 filas exactas**, runtime/CLI coincidentes, 47 completas y únicamente retirada 48 pendiente, checksums correctos. Copia persistente disponible/huellas correctas y catálogo de la tabla todavía idéntico al respaldado.
3. La CLI nativa de macOS falla en un **status previo** con P1011/TLS, sin DDL. Se usa Prisma **7.10.0** en contenedor Linux local con imagen/base fijadas, certificado raíz de la cadena ya verificada y validación TLS estricta, sin desactivarla ni introducir servicio/proveedor nuevo. El primer deploy Linux aborta la transacción y deja intento 48 sin finalizar, **0 pasos**; diagnóstico por ambas conexiones confirma tabla vacía/catálogo idéntico y resto del esquema/permisos/historial original intactos.
4. La sonda READ ONLY del pooler de sesión devuelve **NULL** para la marca enviada por `options` de arranque. El error original de Prisma solo informa transacción abortada y no guarda logs SQL en ese intento; no se inventa una traza más concreta. La conexión directa estándar probada no resuelve DNS (ENOTFOUND), sin escrituras. No se quita la puerta de aprobación ni se edita el SQL para sortearla.
5. Se pide autorización específica para corregir y conservar el intento; usuario elige **«Sí, corregir y completar»**. Ensayo local nuevo reproduce fallo → verifica rollback → `migrate resolve --rolled-back` → habilita marca y ejecuta SQL idéntico en la **misma sesión** → `migrate resolve --applied`. **33 pruebas SQL correctas** (18 retirada, 6 paquete, 9 previas), TypeScript/ESLint correctos. Contenedor/red/datos sintéticos retirados.
6. Aplicación real con ese procedimiento, tras revalidar copia/catálogo/cero/identidad y conservar las 47 originales. Un intento de conexión con `options` vacío fue rechazado por el pooler antes de modificar historial/DDL; se omite ese parámetro vacío, sin cambiar SQL/checksums. El intento fallido anterior se **marca revertido mediante Prisma**, no se borra. Se ejecuta literalmente la migración versionada con SET previo de aprobación en el mismo cliente, BEGIN/READ COMMITTED, lock antes de vaciedad, timeouts, controles de contrato y DROP RESTRICT. Se limpia la marca de sesión y Prisma registra la aplicación con el checksum original.

**Verificación final, 01-01-2027 14:44:40 UTC:** **48 migraciones completas, 0 pendientes y 0 sin resolver** por runtime/CLI con TLS verificado; `prisma migrate status` Linux correcto. Hay **49 registros de historial**, no 49 migraciones completas: 48 completas y el intento 48 previo conservado como revertido (0 pasos). Las 47 entradas originales permanecen idénticas.

- PaymentApproval ausente en ambas conexiones, vacía antes del DROP y comprobada de nuevo bajo el bloqueo por el SQL.
- Catálogo completo de las **66 tablas supervivientes de public** (65 de aplicación + `_prisma_migrations`) y enums idénticos: columnas/defaults, propietario/ACL, constraints/FKs/índices, RLS/políticas y triggers propios. No se afirma identidad fila a fila durante la operativa concurrente: **la operación no lee ni modifica filas de negocio**.
- SELECT **LIMIT 0** correcto en 11 tablas relacionadas del detalle (Payment, aplicaciones, movimientos, acreedor/medio/cuenta, User, Invoice, CurrentExpense y Advance), sin registros individuales. GET remoto de detalle **sin cookies/sesión devuelve 401** antes de consultar el ID ficticio. No prueba detalle autorizado real, navegador o permisos EXECUTE con usuarios reales.
- Copia real/manifest/catálogo/SQL compensatorio siguen fuera de Git en almacenamiento local persistente privado; resultado de aplicación añadido allí. Sin backup remoto nuevo ni cambios de permisos/variables/roles/contraseñas. Contenedores CLI propios retirados; imagen local de herramienta conservada, sin credenciales incorporadas.

Evidencia privada: `payment-approval-authorized-completion-wqcpOu/{before,reverted,after,result}.json` y logs Prisma; diagnóstico anterior `payment-approval-real-application-dFquRw/failure-diagnostic-private.json`; `postgres-security-QFKxaF/vitest.json` (33 SQL) y `payment-approval-completed-vitest.json` (suite habitual posterior). No publicar configuraciones ni copias reales.

**Pendiente de código:** producción conserva A1 compatible en `8926c01` y la retirada definitiva se publicó en `juan` `a10038e`; llevar esquema/migración a main mediante revisión habitual antes de operar futuras migraciones desde esa rama. No ejecutar la herramienta de preflight antigua que exige la existencia de PaymentApproval sobre el destino ya retirado. AuthorizationParameter y RecurringContract siguen intactas; su retirada requiere fases y autorizaciones propias.

## Reversión

- **A1/A2, con tabla conservada:** restaurar el código anterior recupera la consulta original. No hay DDL/datos que revertir en esta entrega.
- **Tras A4:** no basta con volver al servidor antiguo. Antes hay que restaurar esquema y, si corresponde, datos; la compensatoria sobre copia schema-only se ha ensayado localmente después de COMMIT. En el destino real exige su copia fresca/revisada; registrar la corrección con una migración nueva, sin manipular checksums/historial aplicado.
- No prometer que recrear una tabla vacía recupera evidencias históricas. Cualquier aparición de registros cancela el plan basado en vaciedad.

## Verificación local de A1

- **1.724 pruebas en 180 archivos**, 0 fallos/pendientes; TypeScript, ESLint y build de producción correctos.
- Las regresiones de detalle cubren ORDERED/VOID/CLOSED, JSON completo con `approvals: []`, conservación de campos históricos y relaciones, ausencia de escrituras, 401/403/404 y propagación del fallo de lectura como 500.
- El mock rechaza la antigua relación y se comprueba la consulta exacta. **No equivale a PostgreSQL sin tabla, servidor HTTP real o despliegue.**
- Se escribió primero el contrato nuevo: falló en cuatro casos con la implementación antigua; tras retirar el include pasa.
- La primera suite completa detectó una prueba del dashboard que seleccionaba 2024, ya fuera de las opciones al entrar en 2027. Se cambió solo esa prueba para seleccionar el año anterior al actual; componente/producto sin cambios.
- Servicios reales aislados con DATABASE_URL/DIRECT_URL locales inoperantes, Storage vacío y opciones de seguridad de prueba; sin datos de negocio.

Informes privados en el temporal aprobado: `payment-approval-compat-red.json` y `payment-approval-compat-vitest.json`. Sin nuevos proveedores, migraciones, cambios de permisos/variables/datos, seeds, commit/push o despliegue.
