# PaymentApproval — paquete preparado, NO activo

`retire.sql` **no pertenece a `prisma/migrations`** y no se ejecuta con el despliegue o `prisma migrate deploy`. El esquema principal aún conserva el modelo y sus relaciones.

La versión A1 `d850dc5` está incluida en **main `8926c01`**, cuyo deployment figura **Production/success** en GitHub. Se ha comprobado el código remoto, no sesiones/operativa ni drenaje de procesos anteriores; el [plan](../../../docs/audits/table-retirement-rollout-2027-01-01.md) registra el detalle y límites de la integración. **No copiar a migraciones activas ni ejecutar en Supabase**: confirmar main no autoriza el borrado. Preflight/copia reales y TypeScript candidato se verifican en el seguimiento siguiente; falta autorización separada.

## Contenido preparado

- `retire.sql`: retirada protegida de una sola tabla, con habilitación explícita.
- `schema-change.mjs`: genera en memoria el candidato de 65 modelos, retirando solo el modelo y las dos relaciones de PaymentApproval; no modifica el esquema principal.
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

En una **copia privada** de la carpeta de migraciones ensaya además `20270101000000_retire_payment_approval` como migración 48 y una compensatoria como 49. Ambas se registran normalmente con Prisma y checksums; no se reescriben las 47 anteriores. No existen esas migraciones en la carpeta activa del repositorio.

Para registrar la retirada, la conexión del ensayo habilita la marca de sesión mediante `options=-c fans.retire_payment_approval=approved-after-a2`; la recuperación exige su marca separada. Son controles de ejecución, no autorizaciones ni prueba del destino. La compensatoria convierte los SET del dump a SET LOCAL y no permite que el search_path vacío de pg_dump impida a Prisma registrar el resultado después del COMMIT.

Si la tabla ya existe, la recuperación aborta sin sobreescribirla. Si tiene registros, la retirada aborta; no se borra evidencia para hacer pasar el control.

## Seguimiento autorizado de la copia real

El 01-01-2027 se renueva el preflight READ ONLY/TLS (0 filas, 47 migraciones correctas), se obtiene copia **real schema-only** de esta tabla vacía y se restaura con psql y SQL compensatorio en PostgreSQL local sin red/puertos: catálogo, propietario/grants/RLS/constraints/índices coinciden. Contenedor tmpfs retirado. Se genera además cliente candidato 65 modelos y TypeScript pasa en copia privada de aplicación/fixtures, sin tocar esquema/cliente principales. [Evidencia y límites](../../../docs/audits/table-retirement-rollout-2027-01-01.md#preflight-renovado-copia-real-y-cliente-candidato).

La copia real está únicamente en almacenamiento local temporal privado, no en este paquete ni en Git; no equivale a backup remoto duradero. Verificar disponibilidad/huellas/vigencia antes de aplicar. Los artefactos de las suites reproducibles siguen siendo sintéticos y nunca sustituyen la copia del destino.

## Qué NO acredita

No acredita versión activa en producción, desaparición de procesos antiguos, copia remota disponible, lectura con sesiones reales o autorización de retirada real. La copia y los artefactos generados por las pruebas **solo contienen el estado local sintético** y nunca deben aplicarse en Supabase.

La recuperación **después de COMMIT** queda ensayada en local, además del rollback transaccional anterior. Antes de ejecutar de verdad siguen siendo obligatorios: comprobar operativa/destino efectivo y servidores antiguos, revalidar vaciedad/dependencias y vigencia/disponibilidad de la copia real con sus propietarios/grants/RLS y autorizar explícitamente la aplicación. Mantener el paquete inactivo hasta entonces.
