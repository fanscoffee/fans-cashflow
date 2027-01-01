# PaymentApproval — retirada aplicada y verificada

`retire.sql` es la fuente ensayada, idéntica a la nueva [migración protegida](../../migrations/20270101000000_retire_payment_approval/migration.sql). El esquema principal tiene **65 modelos**, sin PaymentApproval ni sus dos relaciones. Las 47 migraciones anteriores no se modifican.

**Aplicada y verificada con autorización el 01-01-2027 a las 14:44:40 UTC** en la base configurada: **48 migraciones completas, 0 pendientes/sin resolver**, PaymentApproval ausente y resto de esquema/permisos preservados. Captura de Vercel confirma Production/Current `8926c01` con el dominio habitual; usuario confirma solo ese dominio y autoriza la corrección del procedimiento tras el fallo descrito abajo. Producción conserva A1 compatible; esquema/migración definitiva en `juan`, sin fusionar main. [Evidencia y límites](../../../docs/audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada).

**Atención en otros destinos:** está en la ruta de migraciones. `build`/`postinstall` solo generan cliente; `prisma migrate deploy` intentará aplicarla **si está pendiente**. Sin marca explícita abortará y puede dejar intento fallido aunque el DDL revierta. No añadir la marca permanentemente ni usar deploy como preflight. En el destino ya actualizado no vuelve a ejecutarse. **No editar este SQL ni su checksum**, tampoco la copia fuente; no usar `db push`.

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

Resultado final 01-01-2027: **33 pruebas SQL correctas** en PostgreSQL 17.12 —18 de retirada, 6 de paquete completo y 9 de seguridad anteriores—. Contenedor/red y datos tmpfs retirados.

El ensayo completo crea otra base desechable dentro del mismo contenedor, reproduce con Prisma las **47 migraciones originales** y añade solo datos sintéticos. Obtiene una copia `pg_dump --schema-only`, su huella SHA-256 y metadatos/ACL; comprueba el detalle completo antes/después, restaura con `psql --single-transaction` y verifica la igualdad del catálogo y los permisos.

En una **copia privada** de la carpeta de migraciones ensaya la migración versionada como 48 y una compensatoria como 49. Ambas se registran normalmente con Prisma y checksums; no se reescriben las 47 anteriores. Solo la retirada 48 está versionada en la carpeta activa; la recuperación se prepara desde la copia real revisada cuando sea necesaria, no se deja pendiente para ejecutarse junto a la retirada.

**Incidencia del pooler y procedimiento ensayado/aplicado:** no transmite la marca custom enviada por `options` de arranque. El primer deploy falla sin cambiar la tabla, dejando intento sin finalizar con 0 pasos. Tras autorización adicional y rollback comprobado, Prisma lo marca revertido; se habilita la marca mediante **SET en la misma sesión que ejecuta literalmente el SQL versionado**, conservando todas las comprobaciones. Tras confirmar COMMIT/ausencia de tabla, Prisma registra `resolve --applied`; checksums intactos, intento previo conservado. **49 registros de historial = 48 completas + 1 intento revertido**, no 49 migraciones aplicadas.

La CLI nativa tuvo un fallo TLS previo; se empleó Prisma 7.10.0 en Linux local con verificación estricta/certificado correcto, nunca `rejectUnauthorized=false` ni `sslaccept=accept_invalid_certs`. La recuperación exige su marca separada; no asumir que `options` la transmite en este pooler. La compensatoria convierte SET/search_path del dump a locales a la transacción para no afectar al registro posterior. Ninguna marca sustituye autorización o verificación del destino.

Si la tabla ya existe, la recuperación aborta sin sobreescribirla. Si tiene registros, la retirada aborta; no se borra evidencia para hacer pasar el control.

## Seguimiento autorizado de la copia real

El 01-01-2027 se renueva el preflight READ ONLY/TLS (0 filas, 47 migraciones correctas), se obtiene copia **real schema-only** de esta tabla vacía y se restaura con psql y SQL compensatorio en PostgreSQL local sin red/puertos: catálogo, propietario/grants/RLS/constraints/índices coinciden. Contenedor tmpfs retirado. Se genera además cliente candidato 65 modelos y TypeScript pasa en copia privada de aplicación/fixtures, sin tocar esquema/cliente principales. [Evidencia y límites](../../../docs/audits/table-retirement-rollout-2027-01-01.md#preflight-renovado-copia-real-y-cliente-candidato).

En la continuación autorizada se repiten preflight/copia/restauración y se conserva la copia real en **`~/.local/share/fans-cashflow/recovery/PaymentApproval-20270101-*`**, directorio 0700 y archivos 0600, fuera del repositorio. La ubicación exacta queda en el informe privado. Es almacenamiento local persistente, **no backup remoto**. Verificar disponibilidad/huellas/vigencia antes de aplicar. Los artefactos de las suites reproducibles siguen siendo sintéticos y nunca sustituyen la copia del destino.

Con el esquema principal de 65 modelos y su cliente regenerado pasan **1.732 pruebas habituales, 33 SQL, TypeScript y ESLint**; build del código de aplicación actual verificado en la fase anterior, sin repetirlo por cambios exclusivos de pruebas/documentación. La suite SQL reproduce las 47 originales y el flujo de intento fallido/revertido, aplicación exacta/registro 48 y recuperación 49 solo local.

## Qué NO acredita

Las pruebas locales no acreditan por sí mismas producción: alias/SHA se contrastaron con captura y el uso de solo dominio habitual lo confirmó el usuario. No existe auditoría independiente de cada despliegue antiguo ni lectura del detalle autorizado con sesiones reales. Listado de Obrador comprobado visualmente antes y endpoint de detalle 401 sin sesión después; SELECT LIMIT 0 en relaciones, sin registros de negocio. Copias de las suites sintéticas, nunca aplicarlas en Supabase.

La recuperación **después de COMMIT** está ensayada en local. Si fuese necesaria en el destino real: revisar su copia, habilitar en la misma sesión, registrar compensatoria nueva y coordinar esquema/cliente. No editar las 48 aplicadas ni borrar intentos del historial. Otros destinos necesitan sus propias verificaciones y autorización; esta aplicación no las concede.
