# API — pagos y exportación contable

24 archivos. Las funciones se comprueban con asignaciones/entidad/vigencia y fallback, no equivalen a rol directo. [Pagos](../flows/payments.md) · [convenciones](README.md).

**Retirada operativa local del 01-01-2027:** sin pantalla/menú Pagos y sin nuevas altas; el prefijo se mantiene porque contiene Gastos corrientes, adjuntos de Facturas, permisos y mantenimiento histórico. Gasto anotado = salida ya pagada en la operativa, no documento que necesite segunda ejecución. No hay cambios remotos/esquema ni conversión de datos a PAID.

| URL | Métodos / función | Contrato y efecto | Fuente |
|---|---|---|---|
| `/api/pagos` | GET REQUEST, POST retirado tras sesión/origen | GET conserva histórico con `invoices: []`, `expenses: []`, `pendingExpenses: []`, sin consultar gastos como deuda. POST **410 PAYMENTS_MODULE_REMOVED** antes de leer cuerpo/acceder al negocio; también servicio interno, todos los destinos/mezclas | [route](../../src/app/api/pagos/route.ts) |
| `/api/pagos/[id]` | GET EXECUTE, PATCH AUTHORIZE | Detalle con `approvals: []` de compatibilidad sin consultar PaymentApproval; resto de históricos/relaciones intactos. `{action:"ANULAR",reason}` exige otro actor/periodo, no conciliado/cerrado; compensación y recalcular documentos | [route](../../src/app/api/pagos/[id]/route.ts) |
| `/api/pagos/configuracion` | GET REQUEST | Categorías/acreedores/cuentas/medios activos y entidades para formularios | [route](../../src/app/api/pagos/configuracion/route.ts) |
| `/api/pagos/documentos` | GET EXECUTE, compatibilidad | `invoices: []`, `expenses: []`, sin consultar gastos/facturas como pendientes; mantiene validación de entidad y autorización | [route](../../src/app/api/pagos/documentos/route.ts) |
| `/api/pagos/gastos` | GET G + REQUEST; POST REQUEST | Mes AAAA-MM/búsqueda/paginación; POST gasto extra sin turno, categoría/concepto/importe/justificante/acreedor, REGISTERED sin aprobación | [route](../../src/app/api/pagos/gastos/route.ts) |
| `/api/pagos/gastos/[id]` | PATCH, DELETE servicio | Cambios parciales + updatedAt opcional, estado/periodo/propiedad/aplicaciones; editar deja REGISTERED sin aprobación; borrar VOID, audit/fondo | [route](../../src/app/api/pagos/gastos/[id]/route.ts) |
| `/api/pagos/gastos/[id]/autorizar` | PATCH S, retirado | 410 `EXPENSE_AUTHORIZATION_REMOVED`; sin consultar/escribir gastos ni aprobar/rechazar | [route](../../src/app/api/pagos/gastos/[id]/autorizar/route.ts) |
| `/api/pagos/anticipos` | GET REQUEST; POST servicio | Lista por entidad; alta acreedor no mercancía/importe/fecha/concepto, pendiente y auditoría | [route](../../src/app/api/pagos/anticipos/route.ts) |
| `/api/pagos/anticipos/[id]/autorizar` | PATCH servicio AUTHORIZE | Autorizar/rechazar anticipo, actor distinto solicitante y reglas | [route](../../src/app/api/pagos/anticipos/[id]/autorizar/route.ts) |
| `/api/pagos/acreedores` | GET REGISTER, POST ADMINISTER | Lista saneada; alta código/tipo/nombre/NIF/entidad/últimos 4, estado y auditoría | [route](../../src/app/api/pagos/acreedores/route.ts) |
| `/api/pagos/acreedores/[id]/cuenta` | GET/POST ADMINISTER, PATCH AUTHORIZE | Historial; solicitar cambio de 4 dígitos/motivo; autorizar por segunda persona con canal externo declarado | [route](../../src/app/api/pagos/acreedores/[id]/cuenta/route.ts) |
| `/api/pagos/cuentas` | GET REQUEST, POST ADMINISTER | Cuenta ID/tipo/entidad/responsable/apertura y fondo fijo para caja chica; saldo/movimiento apertura auditable | [route](../../src/app/api/pagos/cuentas/route.ts) |
| `/api/pagos/medios` | GET REQUEST, POST ADMINISTER | Medio ID/tipo/límite/flags; no credenciales de banco | [route](../../src/app/api/pagos/medios/route.ts) |
| `/api/pagos/categorias` | GET REQUEST, POST ADMINISTER | Categorías código/nombre/descripcion; alta auditada | [route](../../src/app/api/pagos/categorias/route.ts) |
| `/api/pagos/asignaciones` | GET, POST ADMINISTER | Asigna usuario/función/entidad opcional, activa y audita | [route](../../src/app/api/pagos/asignaciones/route.ts) |
| `/api/pagos/parametros` | GET, POST ADMINISTER | PARAMETRO versiona/desactiva anteriores por entidad/código; REGLA crea un tramo/función, no versiona automáticamente otros tramos | [route](../../src/app/api/pagos/parametros/route.ts) |
| `/api/pagos/adjuntos` | POST REGISTER | multipart invoiceId/file; no gasto; PDF/JPEG/PNG >0 hasta 6 MiB, MIME real, sube Storage + metadata/audit, compensa error | [route](../../src/app/api/pagos/adjuntos/route.ts) |
| `/api/pagos/adjuntos/[id]` | GET REGISTER | URL privada firmada 300 s, 503 sin Storage, 502 fallo externo | [route](../../src/app/api/pagos/adjuntos/[id]/route.ts) |
| `/api/pagos/conciliacion/importar` | POST RECONCILE | Cuenta/archivo/movimientos JSON 1–2000, fechas/dirección/importes; hash por contenido, rechazo duplicado, persiste extracto/movimientos | [route](../../src/app/api/pagos/conciliacion/importar/route.ts) |
| `/api/pagos/conciliacion` | GET, POST RECONCILE | Lista; casar movementId/paymentId por cuenta/entidad/importe exactos y otro actor; marca ambos conciliados/audita | [route](../../src/app/api/pagos/conciliacion/route.ts) |
| `/api/pagos/caja` | GET RECONCILE, POST según acción | ARQUEO exige custodio responsable distinto verificador; REPONER EXECUTE exige arqueo validado/único e importe justificado, aumenta saldo | [route](../../src/app/api/pagos/caja/route.ts) |
| `/api/pagos/cierres` | GET, POST RECONCILE | Entidad/año/mes; rechaza salidas sin conciliar y periodo cerrado, guarda cierre/métricas | [route](../../src/app/api/pagos/cierres/route.ts) |
| `/api/pagos/indicadores` | GET RECONCILE | Periodo validado, métricas calculadas sin cerrar | [route](../../src/app/api/pagos/indicadores/route.ts) |
| `/api/gestoria/export` | GET G | from/to fechas reales, filtra **createdAt** y solo capturas sin vínculo; XLSX, no-store | [route](../../src/app/api/gestoria/export/route.ts) |

Fuentes de filas cuyo path se deriva del nombre:

- [medios](../../src/app/api/pagos/medios/route.ts), [parámetros](../../src/app/api/pagos/parametros/route.ts).
- [importar](../../src/app/api/pagos/conciliacion/importar/route.ts), [conciliación](../../src/app/api/pagos/conciliacion/route.ts).
- [caja](../../src/app/api/pagos/caja/route.ts), [cierres](../../src/app/api/pagos/cierres/route.ts), [indicadores](../../src/app/api/pagos/indicadores/route.ts), [export gestoría](../../src/app/api/gestoria/export/route.ts).

Gastos corrientes no requieren AUTHORIZE ni matriz por importe/categoría. REGISTERED y estados históricos siguen consultables/gestionables desde gastos según sus reglas, **no se ofrecen como pendientes de pago**. Dashboard/documentos entregan listas pagables vacías. No se reactivan rechazos/borradores/anulados/cerrados ni se convierten registros a PAID ni a pagos/ledger automáticamente. Etiquetas en [current-expenses.ts](../../src/lib/current-expenses.ts).

`createPayment` conserva su firma antigua solo para rechazar con 410, sin accesos a Prisma. Consultas y mantenimiento histórico, permisos de anticipos y servicios compartidos mantienen sus controles; no se borran entidades/roles/saldos ni se altera la anulación compensada previa. No toda API conservada equivale a una pantalla activa o a una capability comercial. [Activación previa del enum](../flows/payments.md#activación-del-estado-registrado), [payments.ts](../../src/lib/payments.ts), [payments-http.ts](../../src/lib/payments-http.ts).

**Retirada gradual aplicada/verificada, 01-01-2027:** GET detalle no consulta `PaymentApproval`, conserva `approvals: []` y permisos/resto de datos. Modelo/dos relaciones/tabla real retirados con autorización, **48 migraciones completas sin pendientes/sin resolver**, intento fallido conservado como revertido. No cambia el contrato HTTP. Se verifica 401 real sin sesión e IDs reales no consultados; detalle autorizado real no probado. Producción mantiene A1 compatible; esquema/migración en juan, pendiente revisión/fusión habitual a main. [Aplicación y límites](../audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada).

**Diagnóstico previo (31-12-2026):** las tres candidatas estaban vacías; el detalle entonces consultaba `approvals`. GET/POST parámetros sigue usando su tabla junto a reglas, y POST de gastos extra/turno sigue admitiendo `contractId`. No tratar la retirada física como desplegada ni eliminar `/parametros` completo: administra también reglas de anticipos. [Evidencia histórica y compatibilidad propuesta](../audits/priority-table-retirement-2026-12-31.md).

Pagos de facturas retirados, sin borrar historia: GET detalle/dashboard, PATCH ANULAR y conciliación de pagos anteriores mantienen sus contratos/permisos. P1c devuelve `null` en indicadores y nuevos cierres, no cuenta facturas ni afirma ausencia de deuda; cierres previos intactos. [Alcance y despliegue](../flows/payments.md#pagos-de-facturas-retirados).
