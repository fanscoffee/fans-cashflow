# Gastos, autorizaciones, ejecución y control

Fuente de reglas: [payments.ts](../../src/lib/payments.ts); contratos HTTP [API pagos](../api/payments.md). No hay conexión bancaria de ejecución.

## Solicitar y modificar gasto

Pantallas de seguimiento: **Gestión → Gastos corrientes**, `/admin/gastos` o `/socio/gastos`. Facturas se dedica a documentos operativos; Pagos mantiene autorización/rechazo y ejecución. El cambio de ubicación no modifica datos, permisos ni endpoints.

- Turno → CurrentExpenseForm → POST turno/gastos, fuerza cafetería/sin justificante, no exige asignación REQUEST genérica para ese camino.
- Extra desde seguimiento → POST pagos/gastos, REQUEST, periodo abierto, categoría/justificante/acreedor/concepto válido.
- Alta guarda PENDING_AUTHORIZATION, solicitante y auditoría; turno recalcula fondo.

Editar envía diferencias y updatedAt si disponible → PATCH; valida propietario/gestor, estado editable, periodo y ausencia de aplicaciones. Cambio efectivo borra autorización/rechazo, vuelve pendiente y audita; puede propagar fondo a turnos posteriores. Sin cambios UI cancela sin petición.

Anular confirma → DELETE lógico VOID, audita/recalcula fondo. No elimina registro. Cancelar formulario/confirmación no escribe; fallos visibles y preservan contexto.

## Autorizar

PaymentsPanel → aprobar/rechazar → PATCH autorizar con ID sesión/updatedAt. Servicio exige AUTHORIZE y regla de importe; no solicitante ni último editor auditado en aprobación. Rechazo necesita motivo; UI usa uno fijo. Éxito recarga.

Anticipos tienen solicitud/autorización análogas por API, no CRUD completo en UI. No confundir anticipos con Expense legacy.

## Ejecutar pago

Panel selecciona entidad/documento/medio/cuenta/fecha/importe y envía **una** aplicación; API admite varias:

1. EXECUTE, periodo abierto, cuenta/medio/acreedor activos y compatibles.
2. Locks de cuenta y documentos; misma entidad/acreedor, documento conformado/autorizado, pendiente suficiente, sin duplicados.
3. Ejecutor distinto de autorizador de gasto/anticipo o confirmedById de factura.
4. Decimal suma aplicaciones; no exceso; límite de medio; efectivo requiere saldo, compra menor caja chica.
5. En una transacción: secuencia/número, Payment ORDERED, aplicaciones, FundsMovement negativo, saldo de cuenta, estados pagados y auditoría.

No llama a API bancaria. UI muestra éxito/limpia/recarga o error; cambio de entidad puede conservar selección previa, servidor debe rechazar incompatibilidad. Reintento de POST no es garantía de idempotencia: comprobar registro antes de repetir.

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
