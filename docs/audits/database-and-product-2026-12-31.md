# Auditoría de tablas y preparación como producto

**Fecha:** 31-12-2026. **Código auditado:** `4bb15ca`, rama `juan`, árbol inicialmente limpio. Trabajo de diagnóstico y documentación, no refactorización ni autorización para retirar tablas o cambiar permisos.

**Revisión posterior autorizada de candidatas:** [contratos, aprobaciones y parámetros](priority-table-retirement-2026-12-31.md). Recuentos exactos: las tres vacías y ningún gasto vinculado a contrato. Son candidatas a retirada **tras adaptar código/contratos**; no se ha borrado ninguna. Las afirmaciones de «solo catálogo/sin COUNT» de esta auditoría describen su fase inicial, no esa revisión posterior.

## Conclusión ejecutiva

1. **66 modelos de aplicación, 66 tablas presentes en Supabase.** En `public` solo aparece además `_prisma_migrations`, necesaria para Prisma. No se encontraron tablas de negocio ajenas al esquema actual.
2. **No se puede afirmar que las 66 se utilicen en la operativa de producción.** Hay evidencia de código directo/SQL/relaciones para 65; `RecurringContract` conserva una FK y un campo aceptado por API, pero no un circuito funcional completo. Tener tabla, referencias o estadísticas no prueba que usuarios hayan utilizado la función.
3. La clasificación funcional es **61 tablas de circuito implementado, 2 de compatibilidad/consulta heredada, 1 de administración sin consumidor de negocio localizado, 1 condicional y 1 reserva incompleta**. [Inventario exhaustivo de las 66](table-inventory-2026-12-31.md).
4. **No recomiendo borrar ninguna tabla en esta entrega.** Las candidatas a revisión requieren decisión de producto, verificación de datos/dependencias expresamente autorizada y una migración distinta, reversible y ensayada.
5. **Prioridad anterior a comercializar: permisos de base de datos.** Se detectaron 41 tablas de `public` sin RLS y con privilegios de roles cliente. No se modificaron; no se verificó la exposición HTTP de la Data API ni se probaron accesos a registros.
6. La modularización ya tiene una base útil: **Cupones**. El siguiente incremento recomendado es **Encargos**, seguido de Personal. No empezar por separar físicamente la base ni por reescribir Pagos.

## Qué se comprobó realmente

### Base configurada, solo lectura

- Dos conexiones independientes, runtime y CLI, con TLS/certificado verificados; mismo proyecto/base que la configuración de Storage.
- Transacciones **`REPEATABLE READ READ ONLY`**, con timeouts. Consultas de catálogo PostgreSQL, estadísticas agregadas del sistema e historial de migraciones.
- **47 migraciones completas, 0 pendientes/fallidas, checksums coincidentes** con los archivos locales.
- Presencia de las 66 tablas y coincidencia de nombres de sus **752 columnas escalares**. Sin columnas escalares adicionales/faltantes respecto a Prisma.
- **129 FKs** de `public` relacionadas con la aplicación, todas validadas; **219 índices** de `public`, todos válidos/listos. Todas las tablas públicas tienen PK.
- Inventario de tablas/vistas de esquemas no internos de PostgreSQL, grants, RLS, políticas y dependencias de catálogo. No hay vistas ni triggers de usuario ni funciones no pertenecientes a extensiones en `public`.
- Comprobación adicional del runtime: permisos CRUD y acceso por propiedad/BYPASSRLS sobre las 67 tablas públicas. Esto es evidencia para preparar una corrección de permisos, **no permiso para aplicarla**.

No se ejecutaron SELECT sobre filas de clientes, usuarios, nóminas, facturas, gastos o fondos; tampoco `COUNT(*)` de tablas de negocio. No se hicieron escrituras, seeds, migraciones, GET de aplicaciones, descargas o pruebas de explotación. No se consultaron secretos de Vault ni objetos de Storage.

**Límites:** no se certificaron todos los tipos/defaults mediante un diff completo de base, integridad fila a fila, coste de consultas, consumidores externos, backups/restauración, configuración del despliegue o uso real de cada pantalla.

### Código y relaciones

Se analizaron **459 archivos propios** de `src`, scripts y seed con AST TypeScript, excluyendo cliente generado y dependencias. Se distinguieron:

- Operaciones Prisma directas, SQL etiquetado y operaciones de relación (`include`, `select`, escrituras anidadas).
- Código runtime, pruebas y scripts de mantenimiento.
- Alcanzabilidad de archivos desde entradas de la aplicación. No equivale a demostrar que cada función dentro de un archivo se invoque.
- Dependencias por FK y revisión manual de los casos sin productor/consumidor claro.

**Ejemplo de falso positivo evitado:** `InvoiceLine`, `InvoiceTax`, `PhysicalInventoryLine`, `InventoryMovement` y `ProductionConsumption` no necesitan llamadas independientes a su delegate para estar activas: se crean/leen mediante sus cabeceras. No deben eliminarse por una búsqueda textual de `prisma.nombreTabla`.

Los contadores `pg_stat_*` tienen horizonte acumulado y pueden incluir mantenimiento, herramientas o versiones anteriores. Un contador positivo no identifica al consumidor y cero no acredita tabla vacía/inútil. Se observaron señales acumuladas de escritura en 43 tablas de aplicación, **sin convertir esa cifra en un recuento de funciones usadas hoy**. Los detalles de volumen quedan en el informe privado.

## Hallazgos priorizados

### A-01 · Alta: grants de cliente y cobertura RLS

Clasificación de las **67 tablas de `public`**:

| Situación de catálogo | Tablas |
|---|---:|
| RLS habilitado, sin grants de tabla a roles cliente | 11 |
| RLS habilitado, con grants de tabla a roles cliente | 15 |
| Sin RLS, con grants de tabla a roles cliente | 41 |

Las 41 últimas son **40 tablas de aplicación y `_prisma_migrations`**. Los roles `anon` y `authenticated` tienen USAGE del esquema y privilegios SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER sobre esas tablas. Las otras 15 con grants tienen RLS sin políticas cliente: RLS bloquea las operaciones por fila, pero **no sustituye la retirada de privilegios innecesarios** ni protege operaciones como TRUNCATE.

No se localizó un override `pgrst.db_schemas` en los ajustes de rol/base inspeccionados. **Su ausencia no demuestra que la Data API esté apagada o que `public` no esté expuesto:** puede configurarse fuera de esos catálogos. No se enviaron peticiones a la Data API con claves cliente ni se accedió a filas.

**Consecuencia:** la autorización Auth.js de los handlers no protege un acceso paralelo a PostgreSQL/Data API si esa superficie está habilitada. No hay evidencia en esta auditoría de una filtración o modificación, pero hay un riesgo que no debe aceptarse como configuración comercial predeterminada.

**Remediación propuesta, separada y sujeta a aprobación:**

1. Confirmar configuración de exposición de la Data API y consumidores reales del proyecto.
2. Ensayar una migración aditiva que habilite RLS donde falta y retire privilegios PUBLIC/anon/authenticated innecesarios en las tablas de aplicación y metadatos de Prisma.
3. Conservar acceso del runtime/CLI; no introducir políticas `auth.uid()` para IDs Auth.js, MFA obligatorio, cambio de contraseñas ni proveedores adicionales.
4. Probar lectura/escritura autorizadas del servidor y denegación de roles cliente con datos sintéticos en PostgreSQL aislado. Verificar todas las tablas, incluidos privilegios de columna/default privileges.
5. Aplicar solo con autorización, verificar catálogo y operativa autorizada y conservar reversión revisada. No cambiar tablas gestionadas por Supabase.

El detalle por tabla de permisos efectivos queda **fuera de Git**; esta página no contiene proyecto, hosts, claves ni métricas de registros individuales.

### A-02 · Media: `RecurringContract`, reserva conectada pero no implementada

No hay delegate Prisma, CRUD, pantalla, creación de contratos o generador recurrente localizado. Sin embargo:

- `CurrentExpense.contractId` mantiene una FK validada.
- La entrada de alta de gasto admite `contractId` y lo persiste.
- La edición de gasto protege cambios de entidad/categoría/acreedor si hay contrato.

Por tanto, no es una tabla completamente aislada. El tipo de justificante «Contrato» tampoco demuestra que exista un motor de recurrencia.

**Decisión recomendada:** mantenerla sin ampliación hasta decidir si la recurrencia forma parte del producto. Si se descarta, retirar primero contrato API/FK con plan de compatibilidad; no ejecutar `DROP` basándose en las estadísticas.

### A-03 · Media: `PaymentApproval`, consulta sin productor actual

Se lee desde `Payment.approvals` en el detalle de pago. No se localizaron escrituras runtime, incluidas las anidadas, en el flujo actual. Existen mocks de creación en pruebas; **los mocks no son una implementación**.

**Decisión recomendada:** clasificarla como compatibilidad/reserva y mantenerla hasta revisar conservación y datos con autorización. No debe presentarse como una aprobación de pagos plenamente implementada ni reutilizarse para reintroducir la autorización retirada de gastos.

### A-04 · Media: `AuthorizationParameter`, configuración sin efecto localizado

Hay GET/POST versionados y auditoría en `/api/pagos/parametros`, pero no se encontró un consumidor runtime de sus valores fuera de ese endpoint. El motor de autorización de anticipos consulta **`AuthorizationRule`**, no esta tabla.

**Decisión recomendada:** conservar compatibilidad, documentar que almacenar un parámetro no cambia reglas operativas y decidir qué parámetros necesita el producto. No trasladar silenciosamente límites financieros a esta tabla ni eliminar `AuthorizationRule`.

### A-05 · Informativa: `AuthenticationRateLimit`, condicional, no sobrante

Tiene lector/escritor SQL y activación mediante `AUTH_RATE_LIMIT_BACKEND=postgres`; el entorno local inspeccionado resuelve `memory` por defecto. El catálogo de estadísticas sí contiene señales de escritura: **no se puede concluir que nunca se haya usado o que esté apagado en producción**.

**Decisión recomendada:** conservar. Confirmar configuración de cada despliegue antes de cualquier retirada/activación; es infraestructura de seguridad, no módulo comercial.

### A-06 · Conservación obligatoria: legacy y conceptos distintos

- `Expense` sigue descontando del fondo y apareciendo en lecturas/exportaciones; su alta está retirada, pero siguen corrección/borrado autorizados. No confundirla con `CurrentExpense` ni borrar sus importes.
- Retirar pagos nuevos de facturas no retira `Invoice`, `Payment`, `PaymentApplication` o sus históricos. Conformidad, adjuntos, conciliación y reversión conservan responsabilidades.
- `FundAddition` ≠ `FundAdditionCorrection` ≠ `FundsAccount`/`FundsMovement`: aportación original, rectificación del fondo y tesorería operativa no son duplicados.
- `AccountingInvoice` ≠ `Invoice`: captura de gestoría y documento operativo, con vínculo opcional.
- `PhysicalInventory*` ≠ `InventoryBalance`/`InventoryMovement`: conteo físico frente a libro de movimientos.
- `EmployeeSchedule*` ≠ `EmployeeDay`: planificación frente a trabajo/festivo confirmado. Unificarlo duplicaría compensaciones o acreditaría trabajo previsto.
- `AuditEvent` no tiene lector UI propio localizado, pero es una salida de seguridad/negocio necesaria. La ausencia de una pantalla no justifica borrar auditoría.

## Tablas de Supabase que no pertenecen a los módulos

La inspección de esquemas no internos encontró **108 tablas** —incluido un padre particionado— y **3 vistas**. De ellas, 67 tablas están en `public`; las otras **41 tablas y 3 vistas** son infraestructura gestionada por Supabase/extensiones.

| Esquema | Tablas | Vistas | Tratamiento |
|---|---:|---:|---|
| `public` | 67 | 0 | 66 modelos + historial Prisma |
| `auth` | 27 | 0 | Gestionadas por Supabase; distintas de `public.User` |
| `storage` | 10 | 0 | Infraestructura de buckets/objetos; se usa Storage privado |
| `realtime` | 3 | 0 | Incluye `messages` particionada; no implica integración Realtime propia |
| `vault` | 1 | 1 | Extensión gestionada; no se leyeron secretos ni la vista descifrada |
| `extensions` | 0 | 2 | Vistas de `pg_stat_statements`; no son tablas de negocio |

Que la aplicación use Auth.js y no Supabase Auth **no autoriza eliminar `auth.*`**. No retirar tablas de Storage, Realtime, Vault o extensiones para «limpiar» el producto. [Relación completa de objetos inventariados](table-inventory-2026-12-31.md#infraestructura-gestionada).

## Modularización y siguientes entregas

El objetivo recomendado es **monolito modular**, con el mismo Next.js/Supabase y una base por instalación de cliente. No microservicios, multitenancy ni cobro de licencias implícitos.

Estado contrastado:

- `src/modules/coupons` ya tiene dominio/contratos/entrada pública sin Next/Prisma.
- `src/application` compone Cupones y aplica capacidades; solo Cupones tiene `migrated: true`.
- Los otros nueve módulos del catálogo siguen sin baja comercial completa. Personal/horarios, añadido después, aún no está en ese catálogo.
- **76 de 100 Route Handlers** contienen operaciones directas de modelos/SQL. Mover componentes a carpetas no aislará esos casos de uso.
- El mapa de propiedad propuesto cubre las 66 tablas. Tiene **71 FKs entre grupos**, de las cuales 49 apuntan al núcleo de identidad/auditoría y 22 son entre dominios. Son dependencias a gestionar, no 71 errores ni motivo para borrar FKs.

**Orden propuesto:** cerrar A-01 → extraer Encargos con contratos y adaptador transaccional → Personal → Catálogo/Recepciones → Conteos/Producción → Caja y fronteras financieras. Gastos continúa separado visualmente de Facturas y como subdominio técnico de pagos; no se convierte implícitamente en otro módulo comercial.

La siguiente unidad concreta no necesita cambios SQL: `src/modules/orders/{contracts,service,index}.ts`, composición/adaptador en `src/application`, con rutas actuales intactas, entrega/cupón atómicos y pruebas de contrato. **Propuesto, no implementado en esta auditoría.** [Hoja de ruta actualizada](../modularization/product-roadmap-2026-12-31.md).

## Evidencia y límites de entrega

Informes técnicos privados en el temporal aprobado de OpenCode: `table-catalog-remote.json`, `table-access-private.json`, `table-usage-static.json` y `table-usage-classified.json`. Incluyen catálogo, evidencias estáticas y estadísticas agregadas; no filas del negocio ni credenciales. Scripts auxiliares de auditoría también fuera de Git.

No se ha cambiado código de ejecución, esquema, grants/RLS, configuración, cuentas o datos, ni realizado commit/push/despliegue. Una auditoría estática/catálogo no certifica uso real por usuarios, seguridad HTTP de todas las rutas o despliegue en producción. La retirada de tablas y la corrección de A-01 son decisiones/entregas separadas.
