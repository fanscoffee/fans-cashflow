# Gastos sin autorización, pagos y control

Fuente de reglas: [payments.ts](../../src/lib/payments.ts); contratos HTTP [API pagos](../api/payments.md). No hay conexión bancaria de ejecución.

## Retirada del módulo operativo de Pagos

**01-01-2027, cambio local pendiente de publicación/despliegue:** el usuario confirma que un gasto anotado ya se ha pagado; la segunda pantalla «Pagar» era redundante. Se elimina Pagos de navegación móvil/escritorio y del catálogo/capability comercial; se elimina PaymentsPanel y sus efectos/formulario. `/admin/pagos` y `/socio/pagos` redirigen por servidor a sus pantallas de Gastos corrientes, sin cargar dashboard/pagos.

- Gastos mantiene lista, alta extra/turno, edición/anulación, permisos, periodos y cálculo del fondo existentes. Sigue almacenándose REGISTERED, sin convertir históricos a PAID.
- POST pagos devuelve **410 PAYMENTS_MODULE_REMOVED** después de sesión/origen, antes de leer cuerpo o acceder al negocio; el servicio también rechaza altas para impedir llamadas internas antiguas. Incluye gastos, anticipos, facturas, aliases y mezclas.
- Dashboard/documentos de compatibilidad devuelven `expenses: []`, `pendingExpenses: []` donde existía e `invoices: []`, sin consultar gastos como deudas pendientes. Se conserva consulta de Payment histórico.
- No crear Payment, aplicaciones, movimientos de FundsAccount ni auditorías de pago ficticias al registrar un gasto, ni descontar el fondo otra vez. No se modifican importes/estados reales ni se borran históricos.
- Se conservan las APIs compartidas de gastos/configuración/acreedores/categorías, adjuntos/conformidad de Facturas y mantenimiento histórico autorizado; anticipos mantienen sus controles propios, pero **no pueden ejecutarse como nuevos pagos**. No eliminar `/api/pagos/**` completo por su nombre.

Sin migración, consulta/mutación remota, nuevo módulo comercial configurable ni activación automática de producción. Esta decisión sustituye la separación anterior «Gastos registra / Pagos ejecuta»; los apartados de mantenimiento histórico siguientes no reintroducen altas nuevas.

## Registrar y modificar gasto

Pantallas de seguimiento: **Gestión → Gastos corrientes**, `/admin/gastos` o `/socio/gastos`. Facturas se dedica a documentos operativos; no existe segundo registro de pago. Por decisión del 30-12-2026, gastos sin aprobación/rechazo/matriz, incluida OTR; la retirada del módulo operativo posterior no cambia sus altas.

- Turno → CurrentExpenseForm → POST turno/gastos, fuerza cafetería/sin justificante, no exige asignación REQUEST genérica para ese camino.
- Extra desde seguimiento → POST pagos/gastos, REQUEST, periodo abierto, categoría/justificante/acreedor/concepto válido.
- Alta guarda REGISTERED («Registrado»), solicitante y auditoría, sin atribuir una aprobación ficticia; turno recalcula fondo.

Editar envía diferencias y updatedAt si disponible → PATCH; valida propietario/gestor, estado editable, periodo y ausencia de aplicaciones. Cambio efectivo queda REGISTERED, limpia metadatos de autorización/rechazo previos y audita el antes/después; puede propagar fondo a turnos posteriores. No exige nueva aprobación. Sin cambios UI cancela sin petición.

Anular confirma → DELETE lógico VOID, audita/recalcula fondo. No elimina registro. Cancelar formulario/confirmación no escribe; fallos visibles y preservan contexto.

## Compatibilidad histórica y autorización retirada

Los gastos existentes PENDING_AUTHORIZATION y AUTHORIZED se tratan como registrados, sin bloqueo de aprobación, tanto en UI como al listar/ejecutar pagos y exportar. No se reescriben estados ni aprobadores históricos en una lectura. REJECTED sigue visible como «Rechazado (histórico)» y no se hace pagable automáticamente; DRAFT/VOID/CLOSED tampoco se reactivan. Un gestor puede corregir gastos editables sin pagos, sujeto a las restricciones habituales, para dejarlos registrados.

La antigua cola de aprobación y ahora el propio PaymentsPanel están retirados. PATCH `/api/pagos/gastos/[id]/autorizar` conserva **410 EXPENSE_AUTHORIZATION_REMOVED** autenticado, sin consultar/escribir gastos. `pendingExpenses` queda `[]` por compatibilidad.

Anticipos conservan solicitud/autorización por API, matriz de importes y segregación solicitante/autorizador/ejecutor. Las facturas conservan su conformidad. No confundir anticipos con Expense legacy ni retirar globalmente AUTHORIZE.

## Ejecutar pago — retirado

No hay nueva ejecución: POST y servicio devuelven 410 para todos los destinos. Se retiran el escritor y sus helpers exclusivos de secuencias/targets/salidas; no se retiran los helpers compartidos de permisos, gastos, periodos, agregados históricos o auditoría. REGISTERED significa gasto registrado en la operativa confirmada, no nueva deuda a pagar ni existencia de un Payment. Los estados PAID/aplicaciones anteriores se conservan para interpretar el historial.

## Pagos de facturas retirados

Decisión expresa posterior, implementada localmente el 31-12-2026: **no registrar pagos de facturas**, no solo quitar su aprobación. Se conserva el documento operativo, su conformidad, líneas, albaranes, adjuntos y vínculo contable; no se transforma en gasto corriente para eludir esta retirada.

- La retirada general posterior elimina PaymentsPanel. Dashboard y GET `/api/pagos/documentos` conservan `invoices: []` sin consultar Invoice, ahora también sin derivar gastos pendientes.
- El rechazo anterior **INVOICE_PAYMENTS_REMOVED** queda englobado por **410 PAYMENTS_MODULE_REMOVED** para toda alta, sin parsear cuerpo en HTTP ni crear secuencia/pago/aplicación/movimiento/cambios de saldo o auditoría.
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
