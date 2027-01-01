# Revisión de retirada: contratos, aprobaciones y parámetros

**31-12-2026 · código `4bb15ca` · diagnóstico, no retirada.** Continúa la [auditoría general](database-and-product-2026-12-31.md) por petición expresa de verificar si pueden eliminarse las tablas prioritarias. Conserva los cambios documentales anteriores. No modifica aplicación, Prisma, migraciones, permisos o datos.

**Evolución posterior, 01-01-2027:** [fase A1 implementada solo en local](table-retirement-rollout-2027-01-01.md): detalle sin consultar PaymentApproval y `approvals: []`, modelo/tabla intactos. Las dependencias y el estado «no implementado» de esta revisión describen la instantánea anterior; no confundirlos con el código local posterior ni con un despliegue.

## Dictamen

**Las tres son candidatas a retirada controlada del producto actual. No pueden borrarse directamente con el código vigente.** Se ha descartado contenido que conservar en esta base y en esta instantánea, no la existencia de consumidores externos o futuros.

| Orden recomendado | Tabla | Filas exactas | Dependencia vigente | Dictamen |
|---|---|---:|---|---|
| 1 | `PaymentApproval` | 0 | GET detalle incluye `Payment.approvals`; relaciones de Prisma | Retirable tras sustituir la consulta por compatibilidad explícita. No contiene aprobaciones históricas en la instantánea |
| 2 | `AuthorizationParameter` | 0 | GET/POST de parámetros todavía leen y escriben; comparte URL con reglas | Retirable tras desactivar solo PARAMETRO; conservar `AuthorizationRule` y su administración |
| 3 | `RecurringContract` | 0 | FK desde `CurrentExpense.contractId`, alta y protección de edición | Retirable si se decide descartar la reserva de recurrencia; exige retirar vínculo y compatibilidad de entrada/salida |

**Ninguna tabla eliminada ni migración destructiva preparada/aplicada.** Si se ejecuta una retirada posterior, el inventario pasaría de 66 a 63 modelos, pero eso **no es el estado actual**.

## Evidencia remota de solo lectura

Comprobación final terminada a las **21:07:00 UTC del 31-12-2026** en la base configurada, incluyendo dependencias específicas de la columna `CurrentExpense.contractId`. Conexiones runtime/CLI al mismo proyecto/base que Storage, TLS verificado, transacciones `REPEATABLE READ READ ONLY`, timeouts de sentencia/bloqueo. Ambas devolvieron los mismos resultados.

Se consultaron recuentos exactos autorizados, no valores/IDs/importes/fechas ni documentos del negocio:

| Consulta agregada | Resultado |
|---|---:|
| Filas de `RecurringContract` | 0 |
| Filas de `PaymentApproval` | 0 |
| Filas de `AuthorizationParameter` — incluye inactivas/versiones antiguas | 0 |
| `CurrentExpense` con `contractId IS NOT NULL` — sin filtrar estado | 0 |
| `AuditEvent` por `recordType` de estas tres tablas, nombres españoles/ingleses sin distinguir mayúsculas | 0 |
| `AuditEvent` con acción `PARAMETRO_ACTUALIZADO` | 0 |

Los recuentos no están filtrados por RLS; se contrastó el acceso del rol para las cinco tablas consultadas. **A diferencia de la primera auditoría, aquí sí se recorren filas en PostgreSQL para calcular agregados**, sin devolver su contenido. No confundirlo con `LIMIT 0` o estimaciones `pg_stat_*`.

Dependencias revisadas en catálogo de todos los esquemas:

- **7 FKs** que tocan estas tablas, todas validadas: 6 salientes hacia maestros/pagos/usuarios y 1 entrante desde `CurrentExpense`.
- La única FK entrante localizada es `CurrentExpense_contractId_fkey`; conserva `ON DELETE SET NULL`, que no convierte un DROP de tabla en una operación segura.
- 38 entradas de dependencia sobre tablas/tipos de fila/arrays y la columna `CurrentExpense.contractId`: índices, defaults, constraints y objetos internos; la dependencia externa de tabla identificada es la FK anterior. La columna solo tiene como dependencia localizada esa FK. No equivalen a 38 consumidores.
- Sin vistas dependientes ni triggers propios vinculados o con cuerpo coincidente; sin coincidencias de nombres nuevos/antiguos o `contractId`/`contratoId` en nombres/cuerpos de rutinas inspeccionadas.
- Sin pertenencia a publicaciones PostgreSQL para estas tablas; `cron.job` no está instalado.

**Límites:** la búsqueda textual de rutinas no detecta SQL construido por concatenación o nombres ajenos; `pg_depend` no registra todos los usos en cuerpos SQL/PLpgSQL. No se inspeccionan despliegues, Edge Functions, automatizaciones externas, clientes Data API, backups ni el contenido JSON de todas las auditorías. Los ceros no prueban que nunca hubiera registros borrados. Las dos transacciones no comparten snapshot global; sus resultados coinciden, pero no bloquean escrituras futuras.

## 1. `PaymentApproval`

### Por qué existe y por qué dejó de escribirse

- `4b571f1` introdujo `AprobacionPago` y una escritura en `src/lib/pagos.ts` para excesos (`EXCESO_CONFORMADO`).
- **`a402e32` retiró esa escritura**: indicar un autorizador de exceso desde el ejecutor dejó de ser suficiente y el servicio pasó a rechazar esa entrada con `EXCESS_APPROVAL_REQUIRED`.
- El [servicio actual](../../src/lib/payments.ts) conserva ese rechazo y los límites de pendiente/medio, cuentas, periodo, saldo y segregación de anticipos. No hay un circuito actual de creación de `PaymentApproval` localizado.
- Los mocks `paymentApproval.create` no acreditan un productor: son restos de pruebas, no llamadas de aplicación.

### Qué rompería un borrado directo

El [GET de detalle](../../src/app/api/pagos/[id]/route.ts) incluye `approvals` con su usuario. Aunque todas las respuestas sean listas vacías, la consulta sigue necesitando la tabla: borrarla puede convertir detalles de pago en 500.

No hay FK entrante desde `Payment`: `PaymentApproval.paymentId` apunta a `Payment`, no al revés. No hay que borrar ni reconstruir `Payment`, sus aplicaciones o movimientos.

### Retirada propuesta

1. Retirar el `include` dependiente y mantener `approvals: []` en el JSON de compatibilidad; permisos de detalle intactos.
2. Retirar modelo y relaciones `Payment.approvals`/`User.paymentApprovals`, regenerar cliente y actualizar mocks/contratos.
3. Mantener campos históricos `Payment.excessAuthorizedById`/`excessReason`, indicadores, anulación y auditoría: no forman parte del DROP propuesto.
4. Solo después de comprobar servidores compatibles y que continúa vacía, migración explícita de retirada.

**Conclusión:** primera candidata, por reserva de compatibilidad sin registros y superficie pequeña; no restaurar ni debilitar la aprobación de excesos para justificar su existencia.

## 2. `AuthorizationParameter`

### La ausencia de consumidor tiene causa concreta

- `4b571f1` consultaba `getParameter` para `COMPRA_MENOR_LIMITE` y `COMPRA_MENOR_TOPE_MENSUAL`.
- **`148b820` retiró ese lector y sus controles asociados**, antes de los cambios posteriores de autorización de gastos.
- Hoy los únicos cuatro accesos directos runtime localizados están en [parámetros](../../src/app/api/pagos/parametros/route.ts): listar, buscar versión, desactivar y crear.
- No se localizaron consumidores de la ruta en componentes/hooks runtime ni referencias en scripts/seed actuales; esto no descarta administradores o integraciones por API.
- La matriz usada por [autorización de anticipos](../../src/lib/payments.ts) consulta **`AuthorizationRule`**, que es otra tabla y debe conservarse.

### Qué rompería un borrado directo

El GET hace `Promise.all` de parámetros **y reglas**: una tabla ausente rompe también la administración de reglas en esa URL. POST `PARAMETRO` conserva una escritura real, aunque la tabla esté vacía.

### Retirada propuesta

1. Mantener GET `/api/pagos/parametros` con `{ parameters: [], rules }`, sin consultar el modelo retirado.
2. POST `PARAMETRO` pasa a retirada explícita —por ejemplo 410— **después de autenticar/comprobar ADMINISTER**; no aceptar y descartar silenciosamente.
3. Mantener POST `REGLA`, GET de reglas y `AuthorizationRule`, asignaciones y autorización de anticipos sin cambios.
4. Retirar modelo/relación `User.changedParameters`, mocks y pruebas de versionado de parámetros; añadir pruebas de compatibilidad/410 y administración de reglas.
5. Migración separada una vez desplegado el código compatible y repetida la comprobación de vaciedad.

**Conclusión:** candidata real, no un motor activo a reemplazar. La propuesta no restablece límites retirados ni convierte parámetros guardados en reglas vigentes.

## 3. `RecurringContract`

### Reserva incompleta, no contratos utilizados

- Creada como `ContratoRecurrente` en el módulo inicial; renombrada con el resto del esquema.
- No se localizaron CRUD, delegate directo, relación anidada runtime al contrato, generador recurrente o pantalla de contratos.
- El [esquema](../../prisma/schema.prisma) mantiene las relaciones de User, Creditor, ExpenseCategory y CurrentExpense.
- El [servicio de gastos](../../src/lib/payments.ts) acepta/persiste `contractId`, y no permite cambiar entidad/categoría/acreedor de un gasto vinculado.
- `createShiftExpenseSchema` deriva del alta y también admite el campo: revisar ambos POST, no solo el alta de gastos extra.
- Los formularios actuales no aportan `contractId`. La opción de justificante **«Contrato»** es `ExpenseReceiptType.CONTRACT`, un concepto independiente que no debe quitarse.

### Qué rompería un borrado directo

La FK entrante impide retirar la tabla sin tratar el vínculo. Además, retirar `CurrentExpense.contractId` antes de cambiar los clientes Prisma rompe lecturas/escrituras aunque el campo sea siempre NULL: los campos escalares se seleccionan implícitamente.

La forma JSON puede incluir `contractId` aunque no figure en el tipo UI. Revisar altas, edición, listados, detalle de pago y turnos/dashboard; no limitarse a buscar accesos explícitos a `.contractId`.

### Retirada propuesta

1. Confirmar que no se desarrollará la recurrencia prevista como parte de esta limpieza.
2. Alta extra/turno: rechazar explícitamente referencias no vacías al contrato retirado; no limitarse a quitar el campo de Zod, que podría ignorarlo.
3. Retirar persistencia y restricción de edición específicas de contrato, preservando todos los controles restantes de gasto/turno/periodo/pago.
4. Suprimir modelo, relaciones inversas, FK y columna `CurrentExpense.contractId` de forma coordinada; adaptar las respuestas que precisen `contractId: null` por compatibilidad.
5. Regenerar cliente y desplegar sin consumidores antiguos antes del cambio SQL, con estrategia de transición revisada para que las escrituras anteriores sigan siendo compatibles durante el cambio.

**Conclusión:** candidata condicionada a descartar esa función. No se pierde ningún contrato ni vínculo persistido observado, pero la modificación es más transversal que las otras dos.

## Condiciones de una retirada posterior

Propuesta, no comandos ejecutables ni autorización implícita:

1. Aprobar la retirada funcional y concretar consumidores/despliegues. No cambiar las 47 migraciones ya aplicadas.
2. Preparar primero compatibilidad de aplicación; ensayar esquema anterior/nuevo y versiones concurrentes en PostgreSQL local aislado con datos sintéticos.
3. Definir recuperación verificable. Recrear tablas vacías no recupera futuros datos: abortar si aparecen registros y no prometer reversión sin copia/restauración.
4. Antes del DDL, repetir recuentos/dependencias bajo una ventana coordinada; dentro de la transacción de retirada, bloquear objetivos y vínculo en orden establecido y volver a comprobar. Un COUNT previo aislado no evita una escritura entre revisión y DROP.
5. Migración nueva, explícita, con timeouts y fallo cerrado si existen datos, vínculos o dependencias inesperadas; **no usar CASCADE para ocultarlas**.
6. Verificar esquema/Prisma, migraciones, pruebas financieras, compatibilidad HTTP y operativa autorizada. Nunca probar pagos reales para completar la verificación.

La revisión de permisos/RLS sigue pendiente y no se resuelve eliminando tres tablas. `Expense`, `AuthenticationRateLimit`, `AuthorizationRule`, líneas/documentos y todos los históricos financieros quedan fuera de esta propuesta.

## Verificación y límites de esta entrega

- **79 pruebas aprobadas en 6 archivos**, sin fallos/pendientes: servicio de pagos, detalle/anulación, administración, rutas de flujo y gastos. Servicios reales aislados mediante URL local inoperante/Storage vacío.
- Son regresiones del comportamiento **vigente** con mocks, no una prueba de retirada, SQL concurrente, HTTP real o despliegue. No se ha implementado la compatibilidad descrita.
- Evidencia privada en el temporal aprobado: `audit-priority-table-removal.cjs`, `priority-table-removal-private.json` y `priority-table-review-vitest.json`. Sin credenciales ni contenido individual de registros en estos informes.
- Solo documentación nueva/actualizada; sin cambios de lógica, modelos, esquema, grants/RLS, variables, datos, seeds, commit/push o despliegue.
