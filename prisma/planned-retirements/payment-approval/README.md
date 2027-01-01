# PaymentApproval — retirada versionada, aplicación pendiente

`retire.sql` es la fuente ensayada, idéntica a la nueva [migración protegida](../../migrations/20270101000000_retire_payment_approval/migration.sql). El esquema principal tiene **65 modelos**, sin PaymentApproval ni sus dos relaciones. Las 47 migraciones anteriores no se modifican.

El usuario **autoriza expresamente preparar/publicar en `juan` y aplicar solo esta retirada cuando se verifiquen las condiciones previas**. La autorización no sustituye esas condiciones. A1 está en main `8926c01`, con deployment etiquetado Production/success; falta contrastar el alias efectivo y versiones antiguas. **No se ha aplicado esta migración en Supabase**. [Estado y bloqueo operativo](../../../docs/audits/table-retirement-rollout-2027-01-01.md#retirada-definitiva-autorizada-y-bloqueo-de-aplicación).

**Atención:** ahora sí está en la ruta de migraciones. `build`/`postinstall` solo generan cliente, pero `prisma migrate deploy` intentará aplicarla. Sin la marca explícita abortará; Prisma puede registrar el intento como fallido aunque el DDL revierta. No ejecutar como comprobación ni añadir la marca a variables permanentes del despliegue. Ante fallo, inspeccionar estado e historial antes de decidir una reparación; no editar migraciones aplicadas ni usar `db push`.

## Contenido preparado

- `retire.sql`: retirada protegida de una sola tabla, con habilitación explícita.
- `schema-change.mjs`: genera en memoria el esquema posterior desde el anterior; se mantiene para verificar el contrato del cambio. La fixture histórica vive solo en pruebas.
- `recovery-migration.mjs`: prepara una migración compensatoria desde una copia **schema-only de confianza**, obtenida del destino antes de retirar una tabla comprobada vacía. No es un validador/sanitizador general de SQL.
- Pruebas mínimas y [ensayo completo de migración/recuperación](../../../tests/postgres/payment-approval-migration-package.test.ts).

## Qué comprueba

- Habilitación de sesión explícita, que **no sustituye** autorización, destino, versión, consumidores o recuperación.
- Transacción READ COMMITTED, `row_security=off` para fallar si RLS filtraría el conteo, lock de 2 s y límite de sentencia de 15 s.
- Bloqueo ACCESS EXCLUSIVE **antes** de comprobar vaciedad; sin IF EXISTS o borrado de filas para forzar el resultado.
- Columnas/tipos/no nulos/default, constraints/FKs e índices esperados; sin triggers/políticas/reglas/publicaciones ni rutinas coincidentes.
- DROP de una sola tabla con RESTRICT; dependencias registradas nuevas hacen abortar.

No elimina `Payment`, campos históricos, aplicaciones, movimientos, usuarios o auditoría. La inspección de rutinas es conservadora y no detecta todas las referencias dinámicas/externas; sigue haciendo falta preflight operativo.

## Ensayo reproducible

```sh
pnpm test:postgres:local
```

Reutiliza el contenedor PostgreSQL local desechable existente, sin `.env` ni datos reales. Las [pruebas](../../../tests/postgres/payment-approval-retirement.test.ts) crean fixtures mínimas sintéticas, no una copia de la base ni todo el esquema financiero. Hay pruebas Prisma de lectura antes/después, rechazo por filas/RLS/bloqueos/dependencias y rollback tras fallo inyectado después del DROP.

Resultado 01-01-2027: **32 pruebas SQL correctas** en PostgreSQL 17.12 —18 de retirada, 5 de paquete completo y 9 de seguridad anteriores—. Contenedor/red y datos tmpfs retirados.

El ensayo completo crea otra base desechable dentro del mismo contenedor, reproduce con Prisma las **47 migraciones originales** y añade solo datos sintéticos. Obtiene una copia `pg_dump --schema-only`, su huella SHA-256 y metadatos/ACL; comprueba el detalle completo antes/después, restaura con `psql --single-transaction` y verifica la igualdad del catálogo y los permisos.

En una **copia privada** de la carpeta de migraciones ensaya la migración versionada como 48 y una compensatoria como 49. Ambas se registran normalmente con Prisma y checksums; no se reescriben las 47 anteriores. Solo la retirada 48 está versionada en la carpeta activa; la recuperación se prepara desde la copia real revisada cuando sea necesaria, no se deja pendiente para ejecutarse junto a la retirada.

Para registrar la retirada, la conexión del ensayo habilita la marca de sesión mediante `options=-c fans.retire_payment_approval=approved-after-a2`; la recuperación exige su marca separada. Son controles de ejecución, no autorizaciones ni prueba del destino. La compensatoria convierte los SET del dump a SET LOCAL y no permite que el search_path vacío de pg_dump impida a Prisma registrar el resultado después del COMMIT.

Si la tabla ya existe, la recuperación aborta sin sobreescribirla. Si tiene registros, la retirada aborta; no se borra evidencia para hacer pasar el control.

## Seguimiento autorizado de la copia real

El 01-01-2027 se renueva el preflight READ ONLY/TLS (0 filas, 47 migraciones correctas), se obtiene copia **real schema-only** de esta tabla vacía y se restaura con psql y SQL compensatorio en PostgreSQL local sin red/puertos: catálogo, propietario/grants/RLS/constraints/índices coinciden. Contenedor tmpfs retirado. Se genera además cliente candidato 65 modelos y TypeScript pasa en copia privada de aplicación/fixtures, sin tocar esquema/cliente principales. [Evidencia y límites](../../../docs/audits/table-retirement-rollout-2027-01-01.md#preflight-renovado-copia-real-y-cliente-candidato).

En la continuación autorizada se repiten preflight/copia/restauración y se conserva la copia real en **`~/.local/share/fans-cashflow/recovery/PaymentApproval-20270101-*`**, directorio 0700 y archivos 0600, fuera del repositorio. La ubicación exacta queda en el informe privado. Es almacenamiento local persistente, **no backup remoto**. Verificar disponibilidad/huellas/vigencia antes de aplicar. Los artefactos de las suites reproducibles siguen siendo sintéticos y nunca sustituyen la copia del destino.

Con el esquema principal de 65 modelos y su cliente regenerado pasan **1.732 pruebas habituales, 32 SQL, TypeScript, ESLint y build**. Las pruebas SQL reconstruyen únicamente el contrato legacy como fixture, reproducen las 47 migraciones originales y aplican/recuperan la retirada versionada en bases locales desechables.

## Qué NO acredita

Las pruebas no acreditan el alias efectivo de producción, desaparición de procesos antiguos, copia remota o lectura del detalle con sesiones reales. El listado de Obrador fue comprobado visualmente por el usuario, sin registros. La autorización condicionada ya existe, pero **el bloqueo operativo continúa**. Las copias generadas por las suites son sintéticas y nunca deben aplicarse en Supabase.

La recuperación **después de COMMIT** queda ensayada en local, además del rollback transaccional anterior. Antes de ejecutar de verdad siguen siendo obligatorios: cerrar el bloqueo de despliegue/procesos antiguos, revalidar destino/vaciedad/dependencias y disponibilidad/vigencia de la copia real. Mantener la migración sin aplicar hasta entonces.
