# Gastos sin autorización, pagos y control

Fuente de reglas: [payments.ts](../../src/lib/payments.ts); contratos HTTP [API pagos](../api/payments.md). No hay conexión bancaria de ejecución.

## Registrar y modificar gasto

Pantallas de seguimiento: **Gestión → Gastos corrientes**, `/admin/gastos` o `/socio/gastos`. Facturas se dedica a documentos operativos; Pagos mantiene el registro de pagos. Por decisión expresa del 30-12-2026, los gastos corrientes no pasan por aprobación/rechazo ni por matriz de autorización, incluida la categoría OTR.

- Turno → CurrentExpenseForm → POST turno/gastos, fuerza cafetería/sin justificante, no exige asignación REQUEST genérica para ese camino.
- Extra desde seguimiento → POST pagos/gastos, REQUEST, periodo abierto, categoría/justificante/acreedor/concepto válido.
- Alta guarda REGISTERED («Registrado»), solicitante y auditoría, sin atribuir una aprobación ficticia; turno recalcula fondo.

Editar envía diferencias y updatedAt si disponible → PATCH; valida propietario/gestor, estado editable, periodo y ausencia de aplicaciones. Cambio efectivo queda REGISTERED, limpia metadatos de autorización/rechazo previos y audita el antes/después; puede propagar fondo a turnos posteriores. No exige nueva aprobación. Sin cambios UI cancela sin petición.

Anular confirma → DELETE lógico VOID, audita/recalcula fondo. No elimina registro. Cancelar formulario/confirmación no escribe; fallos visibles y preservan contexto.

## Compatibilidad histórica y autorización retirada

Los gastos existentes PENDING_AUTHORIZATION y AUTHORIZED se tratan como registrados, sin bloqueo de aprobación, tanto en UI como al listar/ejecutar pagos y exportar. No se reescriben estados ni aprobadores históricos en una lectura. REJECTED sigue visible como «Rechazado (histórico)» y no se hace pagable automáticamente; DRAFT/VOID/CLOSED tampoco se reactivan. Un gestor puede corregir gastos editables sin pagos, sujeto a las restricciones habituales, para dejarlos registrados.

PaymentsPanel ya no tiene cola ni botones Autorizar/Rechazar para gastos. PATCH `/api/pagos/gastos/[id]/autorizar` queda retirado: con sesión devuelve **410 EXPENSE_AUTHORIZATION_REMOVED**, sin consultar ni escribir gastos, también para clientes antiguos. `pendingExpenses` se conserva como `[]` en el dashboard por compatibilidad.

Anticipos conservan solicitud/autorización por API, matriz de importes y segregación solicitante/autorizador/ejecutor. Las facturas conservan su conformidad. No confundir anticipos con Expense legacy ni retirar globalmente AUTHORIZE.

## Ejecutar pago

Panel selecciona entidad/gasto/medio/cuenta/fecha/importe y envía **una** aplicación; API admite varias de gastos y anticipos, no de facturas:

1. Rechazo completo de cualquier aplicación INVOICE/FACTURA con 410, antes de acceder a DB. Para destinos vigentes: EXECUTE, periodo abierto, cuenta/medio/acreedor activos y compatibles.
2. Locks de cuenta y documentos; misma entidad/acreedor, gasto registrado o anticipo autorizado, pendiente suficiente, sin duplicados.
3. Ejecutor distinto de autorizador de anticipo. En gastos no hay autorizador; los metadatos antiguos no bloquean al ejecutor que tiene permiso EXECUTE.
4. Decimal suma aplicaciones; no exceso; límite de medio; efectivo requiere saldo, compra menor caja chica.
5. En una transacción: secuencia/número, Payment ORDERED, aplicaciones, FundsMovement negativo, saldo de cuenta, estados pagados y auditoría.

No llama a API bancaria. UI muestra éxito/limpia/recarga o error; cambio de entidad puede conservar selección previa, servidor debe rechazar incompatibilidad. Reintento de POST no es garantía de idempotencia: comprobar registro antes de repetir.

Un gasto registrado no se convierte automáticamente en pagado ni crea movimientos de FundsAccount. El pago parcial deja REGISTERED y el completo PAID; anular un pago completo con saldo restante devuelve REGISTERED. Se mantienen límite de medio, caja chica para MEN, saldo de efectivo y prohibición de sobreaplicar. Si falta acreedor, el gasto puede seguir registrado según sus reglas, pero no se ofrece como pagable hasta tenerlo.

## Pagos de facturas retirados

Decisión expresa posterior, implementada localmente el 31-12-2026: **no registrar pagos de facturas**, no solo quitar su aprobación. Se conserva el documento operativo, su conformidad, líneas, albaranes, adjuntos y vínculo contable; no se transforma en gasto corriente para eludir esta retirada.

- PaymentsPanel no ofrece facturas ni su contador; ignora incluso facturas enviadas por un dashboard antiguo. Dashboard y GET `/api/pagos/documentos` conservan `invoices: []` sin consultar Invoice.
- POST `/api/pagos` conserva el parser de aliases históricos, pero el servicio devuelve **410 INVOICE_PAYMENTS_REMOVED** si cualquier destino es INVOICE/FACTURA, incluso en un pago mixto. No crea secuencia, pago, aplicación, movimiento, cambio de saldo/documento ni auditoría; tampoco lee DB.
- InvoiceForm/OCR no recogen fecha ni importe pagado. POST/PATCH documental rechaza fecha no vacía, importe positivo y estado distinto de PENDIENTE (400); se toleran los defaults antiguos vacíos/cero/null sin registrarlos. Alta guarda fecha/importe nulos. PATCH omite los tres campos financieros, preservando los históricos. «Forma de pago (documento)» sigue siendo metadato del original, no un registro de salida.
- Lista de facturas sin columna Pago; detalle conserva fecha/importe/estado anteriores bajo «Datos históricos de pago (solo consulta)», no presenta PENDIENTE como deuda actual.
- No se borran ni anulan pagos existentes ni sus aplicaciones/movimientos/auditorías. Siguen disponibles la consulta, anulación compensada y conciliación con sus permisos y restricciones previas, también para pagos mixtos históricos. Las facturas con pagos siguen protegidas frente al borrado.
- Indicador de facturas vencidas P1c queda **null**, también en nuevos cierres: seguimiento retirado, no cero deuda. Cierres guardados y totales de pagos históricos se conservan.

No exige migración, seed, reparación, variable o servicio nuevo. Solo será efectivo tras desplegar **UI y servidor**; en esta entrega no se modifica producción.

## Anular pago

API PATCH ANULAR + motivo, AUTHORIZE por actor distinto ejecutor, periodo abierto y no conciliado/cerrado. Compensa con movimiento positivo, recalcula documentos/audita, conserva aplicaciones históricas excluidas por estado VOID. No revierte transferencia externa porque nunca se ejecutó aquí.

## Extractos y conciliación (API)

Importar JSON cuenta/archivo/1–2000 movimientos → hash contenido, único cuenta/hash. No descarga extracto de banco ni parsea CSV automáticamente en UI.

Conciliar movementId/paymentId exige RECONCILE, actor distinto ejecutor, salida pendiente, misma cuenta/entidad/importe exacto y periodos abiertos de ambas fechas. Transacción marca pago/movimiento y auditoría; no conciliación automática por descripción.

## Caja chica/cierre (API)

ARQUEO: custodio responsable distinto verificador, diferencia contado+justificantes−fijo; cero validado. REPONER: EXECUTE, arqueo validado único, importe=justificado; crea reposición/movimiento y aumenta saldo, sin prueba de traslado desde otra cuenta.

Cierre mensual RECONCILE: entidad/periodo, bloquea salidas pendientes de extracto, guarda métricas/cierre y restringe operaciones posteriores. No hay pantalla para todos estos controles.

## Administración y adjuntos

ADMINISTER mantiene cuentas/medios/categorías/reglas/asignaciones. Cambio de últimos 4 bancarios requiere segunda persona AUTHORIZE/canal declarado. No se almacenan claves bancarias.

Revisión de tablas prioritarias (31-12-2026): las tres candidatas estaban vacías, sin gastos vinculados a contratos. Desde A1 el GET de detalle conserva `approvals: []` sin consultar PaymentApproval; sesión/EXECUTE, históricos de Payment y anulación intactos. **Retirada aplicada/verificada con autorización el 01-01-2027:** modelo/dos relaciones/tabla PaymentApproval retirados, 48 migraciones completas sin pendientes/sin resolver. Intento fallido conservado como revertido; SQL protegido idéntico habilitado en la misma sesión, sin omitir controles ni borrar historial. `AuthorizationParameter`, reglas y contractId no cambian. Recuperación de esquema/permisos desde copia real de tabla vacía ensayada localmente; cualquier reversión requiere compensatoria nueva y coordinación de código, nunca editar aplicadas. Producción mantiene A1 compatible; esquema/migración definitiva deben incorporarse desde juan a main por revisión habitual. [Aplicación y límites](../audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada); [diagnóstico previo](../audits/priority-table-retirement-2026-12-31.md).

Adjuntos solo facturas, REGISTER; gastos corrientes no aceptan archivo. Original/metadata y eliminación tienen límites de consistencia Storage-DB en [integraciones](../integrations.md).

## Activación del estado Registrado

La [migración aditiva](../../prisma/migrations/20261230000000_register_current_expenses_without_authorization/migration.sql) añade `REGISTRADO` al enum compartido `CurrentExpenseStatus`, sin UPDATE de datos ni cambios de RLS/permisos. **Aplicada y verificada con autorización el 30-12-2026** en la base configurada: única pendiente, 43 migraciones completadas y checksums correctos; cast del enum y SELECT runtime `LIMIT 0` satisfactorios, sin leer ni modificar gastos. Cliente Prisma regenerado. No se verificó despliegue ni flujo HTTP en Vercel.

Otros entornos deben aplicar la migración con el procedimiento habitual **antes de desplegar** el código nuevo y regenerar Prisma. No eliminar valores antiguos: anticipos y auditorías los conservan. El despliegue exclusivo de UI no elimina los bloqueos del servidor anterior.
