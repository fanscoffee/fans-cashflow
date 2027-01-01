# Retirada gradual de tablas — plan de ejecución

**01-01-2027 · primera fase implementada solo en local.** Base de código `4bb15ca` más los cambios pendientes. Continúa la [revisión de candidatas](priority-table-retirement-2026-12-31.md); no reemplaza sus condiciones de conservación.

## Alcance actual

Se empieza exclusivamente por **`PaymentApproval`**, sin modificar las otras candidatas ni la base:

- [GET de detalle](../../src/app/api/pagos/[id]/route.ts) deja de incluir la relación de aprobaciones y entrega **`approvals: []`** explícitamente.
- Conserva todas las demás propiedades y relaciones consultadas, campos históricos de exceso y controles de sesión/EXECUTE por entidad.
- No cambia PATCH de anulación, pagos, aplicaciones, movimientos, saldos, auditoría o reglas de anticipos.
- Se retiran dos mocks de escritura de aprobaciones que ya no tenían consumidor. Modelo, relaciones de Prisma y tabla **siguen presentes**.
- No hay SQL de borrado en migraciones activas. Build genera el cliente, no aplica una retirada.

**No desplegar suponiendo que la tabla sigue vacía.** El cero del 31-12-2026 es una instantánea. Antes de activar la respuesta vacía hay que confirmar de nuevo, con autorización, que no hay aprobaciones ni escritores/consumidores externos. Si aparecen registros, **detener la retirada y preservar su consulta**; no ocultarlos con la nueva respuesta.

Esta primera entrega no incluye nueva consulta de Supabase, autorización de despliegue o modificación de datos.

## Entregas y puntos de parada

| Fase | Trabajo | Estado | Condición para avanzar |
|---|---|---|---|
| A1 | Quitar lectura runtime de PaymentApproval, respuesta compatible y regresiones | **Implementado/probado localmente** | Revisar diff y autorizar preparación del despliegue |
| A2 | Revalidar vaciedad, identificar consumidores y desplegar A1 sin DDL | **Preflight completado; commit/push autorizados; despliegue pendiente de comprobar** | Cero confirmado por ambas conexiones; usuario confirma solo esta app; verificar versión desplegada y procesos antes de A3 |
| A3 | Retirar modelo/relaciones de Prisma y preparar nueva migración protegida; ensayo SQL local | **Pendiente** | A2 verificada, recuperación y pruebas esquema anterior/nuevo |
| A4 | Aplicar solo retirada de PaymentApproval y verificar | **Pendiente, autorización separada** | Backup/recuperación, cero bajo bloqueo, ningún servidor antiguo ni dependencia inesperada |
| B | AuthorizationParameter: retirar PARAMETRO conservando GET/POST REGLA y matriz de anticipos | **Pendiente** | Compatibilidad y ensayos propios antes de su DDL |
| C | RecurringContract y contractId, conservando el justificante «Contrato» | **Pendiente de decisión funcional** | Confirmar descarte de recurrencia, compatibilidad de altas/lecturas y ausencia de vínculos |

Cada fase de código y cada aplicación SQL tienen su propia revisión. No agrupar los tres DROP ni aplicar cambios de permisos/RLS incidentalmente.

### A2 · Desplegar la compatibilidad, no borrar

Antes de tocar el despliegue:

- [x] Autorizar los recuentos y verificar destino runtime/CLI/Storage.
- [x] Confirmar cero filas de PaymentApproval con un rol que no las oculte por RLS; revisar dependencias. El usuario confirma que solo esta aplicación utiliza la base; no es una auditoría técnica de servicios externos.
- [ ] Si existen filas o consumidores que necesitan sus valores, parar y decidir conservación/consulta antes de publicar A1.
- [ ] Publicar solo el código compatible, sin migración; mantener la tabla.
- [ ] Verificar el detalle con permisos autorizados y denegación sin sesión/EXECUTE, sin registrar pagos de prueba reales.
- [ ] Identificar servidores, trabajos y versiones antiguas; no dar por hecho que un despliegue elimina todos los procesos anteriores.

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

### A3/A4 · Preparar y aplicar la retirada física

La siguiente entrega deberá:

1. Retirar `PaymentApproval`, `Payment.approvals` y `User.paymentApprovals` del esquema local; regenerar cliente. No retirar campos de exceso de `Payment`.
2. Crear una migración nueva; conservar inmutables las 47 anteriores. No dejar un DROP pendiente de aplicación automática en esta fase A1.
3. Ensayar en PostgreSQL desechable local con datos sintéticos: tabla vacía, tabla con filas, dependencias inesperadas, bloqueos/timeouts, rollback de error y funcionamiento con esquema anterior/nuevo.
4. Usar transacción explícita y bloqueo que impida nuevas escrituras durante la comprobación/borrado. Verificar vaciedad **después de obtener el bloqueo**, no solo en un preflight.
5. Abortar ante filas, dependencias o bloqueo prolongado; sin `CASCADE` ni borrado de registros para hacer pasar el control.
6. Aplicar solo con autorización y recuperación revisada; contrastar historial/checksum, esquema, acceso y operativa autorizada.

Esta documentación **no es una migración ejecutada ni un ensayo SQL**. No usar `db push` o DROP manual desde Studio como atajo.

## Reversión

- **A1/A2, con tabla conservada:** restaurar el código anterior recupera la consulta original. No hay DDL/datos que revertir en esta entrega.
- **Tras A4:** no basta con volver al servidor antiguo. Antes hay que restaurar esquema y, si corresponde, datos con un procedimiento ensayado; registrar la corrección con una migración nueva, sin manipular checksums/historial aplicado.
- No prometer que recrear una tabla vacía recupera evidencias históricas. Cualquier aparición de registros cancela el plan basado en vaciedad.

## Verificación local de A1

- **1.724 pruebas en 180 archivos**, 0 fallos/pendientes; TypeScript, ESLint y build de producción correctos.
- Las regresiones de detalle cubren ORDERED/VOID/CLOSED, JSON completo con `approvals: []`, conservación de campos históricos y relaciones, ausencia de escrituras, 401/403/404 y propagación del fallo de lectura como 500.
- El mock rechaza la antigua relación y se comprueba la consulta exacta. **No equivale a PostgreSQL sin tabla, servidor HTTP real o despliegue.**
- Se escribió primero el contrato nuevo: falló en cuatro casos con la implementación antigua; tras retirar el include pasa.
- La primera suite completa detectó una prueba del dashboard que seleccionaba 2024, ya fuera de las opciones al entrar en 2027. Se cambió solo esa prueba para seleccionar el año anterior al actual; componente/producto sin cambios.
- Servicios reales aislados con DATABASE_URL/DIRECT_URL locales inoperantes, Storage vacío y opciones de seguridad de prueba; sin datos de negocio.

Informes privados en el temporal aprobado: `payment-approval-compat-red.json` y `payment-approval-compat-vitest.json`. Sin nuevos proveedores, migraciones, cambios de permisos/variables/datos, seeds, commit/push o despliegue.
