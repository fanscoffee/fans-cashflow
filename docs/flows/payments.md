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

Panel selecciona entidad/documento/medio/cuenta/fecha/importe y envía **una** aplicación; API admite varias:

1. EXECUTE, periodo abierto, cuenta/medio/acreedor activos y compatibles.
2. Locks de cuenta y documentos; misma entidad/acreedor, factura conformada, gasto registrado o anticipo autorizado, pendiente suficiente, sin duplicados.
3. Ejecutor distinto de autorizador de anticipo o confirmedById de factura. En gastos no hay autorizador; los metadatos antiguos no bloquean al ejecutor que tiene permiso EXECUTE.
4. Decimal suma aplicaciones; no exceso; límite de medio; efectivo requiere saldo, compra menor caja chica.
5. En una transacción: secuencia/número, Payment ORDERED, aplicaciones, FundsMovement negativo, saldo de cuenta, estados pagados y auditoría.

No llama a API bancaria. UI muestra éxito/limpia/recarga o error; cambio de entidad puede conservar selección previa, servidor debe rechazar incompatibilidad. Reintento de POST no es garantía de idempotencia: comprobar registro antes de repetir.

Un gasto registrado no se convierte automáticamente en pagado ni crea movimientos de FundsAccount. El pago parcial deja REGISTERED y el completo PAID; anular un pago completo con saldo restante devuelve REGISTERED. Se mantienen límite de medio, caja chica para MEN, saldo de efectivo y prohibición de sobreaplicar. Si falta acreedor, el gasto puede seguir registrado según sus reglas, pero no se ofrece como pagable hasta tenerlo.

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

Adjuntos solo facturas, REGISTER; gastos corrientes no aceptan archivo. Original/metadata y eliminación tienen límites de consistencia Storage-DB en [integraciones](../integrations.md).

## Activación del estado Registrado

La [migración aditiva](../../prisma/migrations/20261230000000_register_current_expenses_without_authorization/migration.sql) añade `REGISTRADO` al enum compartido `CurrentExpenseStatus`, sin UPDATE de datos ni cambios de RLS/permisos. **Aplicada y verificada con autorización el 30-12-2026** en la base configurada: única pendiente, 43 migraciones completadas y checksums correctos; cast del enum y SELECT runtime `LIMIT 0` satisfactorios, sin leer ni modificar gastos. Cliente Prisma regenerado. No se verificó despliegue ni flujo HTTP en Vercel.

Otros entornos deben aplicar la migración con el procedimiento habitual **antes de desplegar** el código nuevo y regenerar Prisma. No eliminar valores antiguos: anticipos y auditorías los conservan. El despliegue exclusivo de UI no elimina los bloqueos del servidor anterior.
