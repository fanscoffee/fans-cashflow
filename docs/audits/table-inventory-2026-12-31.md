# Inventario exhaustivo de tablas — 31-12-2026

[Conclusiones, metodología y permisos](database-and-product-2026-12-31.md) · [Propiedad y hoja de ruta](../modularization/product-roadmap-2026-12-31.md).

**66/66 modelos presentes** en la base configurada; evidencia contrastada con `4bb15ca`. Los grupos siguientes son **propiedad técnica propuesta**, no módulos ya independientes o desactivables.

Estados:

- **A:** circuito implementado, lectura/escritura o relación necesaria. No certifica uso humano en producción.
- **L:** compatibilidad/consulta heredada; no eliminar sin conservación/migración.
- **G:** administración persistida, sin consumidor de negocio localizado.
- **O:** uso condicional por configuración; conservar y verificar despliegue.
- **P:** reserva incompleta con dependencias; decisión de producto pendiente.

Recuento: **A=61, L=2, G=1, O=1, P=1**. «Conservar» no obliga a incluir el módulo en todos los productos; significa que esta auditoría no autoriza borrar su tabla.

**Seguimiento:** [revisión de retirada de las tres candidatas](priority-table-retirement-2026-12-31.md), con recuentos exactos y dependencias. Las tres están vacías en la instantánea posterior, pero el código aún depende de ellas; siguen presentes los 66 modelos y no cambian estos estados por una propuesta.

**Fase posterior A1 (01-01-2027, local):** se retira la lectura de PaymentApproval del detalle, manteniendo `approvals: []`. Su evidencia de include en este inventario es histórica; tabla/modelo y clasificación de compatibilidad se conservan. Parámetros y contratos siguen pendientes. [Plan gradual](table-retirement-rollout-2027-01-01.md).

## Núcleo e identidad — 5

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `User` | A | [auth](../../src/lib/auth.ts), [withAuth](../../src/lib/with-auth.ts), usuarios y FKs de autoría | Núcleo obligatorio; no confundir con `auth.users` |
| `Passkey` | A | [autenticación WebAuthn](../../src/app/api/passkeys/authenticate/route.ts), [verificación](../../src/app/api/passkeys/verify/route.ts) | Conservar credenciales y acceso |
| `WebAuthnChallenge` | A | [registro](../../src/app/api/passkeys/register/route.ts), autenticación/verificación/canje | Conservar; dato efímero, no tabla sobrante |
| `AuthenticationRateLimit` | O | [backend SQL](../../src/lib/authentication-rate-limit-postgres.ts), [selector](../../src/lib/rate-limit.ts) | Conservar; configuración productiva no certificada, existen señales estadísticas de escritura |
| `AuditEvent` | A | [auditoría de pagos](../../src/lib/payments.ts), [perfil](../../src/lib/employee-profile-service.ts), [correcciones](../../src/lib/fund-correction-service.ts) | Conservar; no depende de tener lector UI |

## Caja y fondo — 7

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Shift` | A | [apertura/lista](../../src/app/api/shifts/route.ts), [edición/cierre](../../src/app/api/shifts/[shiftId]/route.ts) | Conservar, propietario de contexto de turno |
| `ShiftClose` | A | [upsert de ticket](../../src/app/api/shifts/[shiftId]/route.ts), [tickets](../../src/app/api/gestoria/tickets/route.ts) | Conservar documento de cierre |
| `Expense` | L | [PATCH/DELETE legacy](../../src/app/api/shifts/[shiftId]/expenses/route.ts), [cálculo del fondo](../../src/lib/shift-fund.ts) | Alta retirada, pero afecta saldos e históricos; no borrar |
| `FundAddition` | A | [alta/lista](../../src/app/api/fund-additions/route.ts), apertura/reapertura | Conservar depósito original |
| `FundAdditionCorrection` | A | [rectificación/consumo](../../src/lib/fund-correction-service.ts), [apertura](../../src/app/api/shifts/route.ts) | Conservar ledger separado y vínculo de incorporación |
| `CashTracking` | A | [clasificación](../../src/app/api/cash-tracking/route.ts) | Conservar; no es ingreso bancario ni aportación |
| `ShiftOperationalReview` | A | [cierre](../../src/app/api/shifts/[shiftId]/route.ts), [bloqueo de producción](../../src/lib/production-control.ts) | Conservar revisión del turno; puente con Producción |

## Personal y planificación — 6

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `EmployeeProfile` | A | [servicio laboral](../../src/lib/employee-profile-service.ts), [pertenencias](../../src/lib/employee-team-queries.ts) | Perfil único, alta/equipos; conservar |
| `EmployeeDay` | A | [jornadas](../../src/lib/employee-profile-service.ts), [festivo confirmado](../../src/lib/employee-schedule-service.ts) | Trabajo real, no fusionar con planificación |
| `EmployeeVacation` | A | [registro/anulación/saldo](../../src/lib/employee-profile-service.ts), bloqueo de turnos | Conservar saldo único por persona |
| `EmployeePayslip` | A | [subida](../../src/app/api/empleados/[userId]/nominas/route.ts), [descarga/retirada](../../src/app/api/empleados/nominas/[id]/route.ts) | Conservar metadatos de documentos privados |
| `EmployeeScheduleWeek` | A | [lectura/publicación](../../src/lib/employee-schedule-service.ts) | Revisión/festivos por equipo/semana |
| `EmployeeScheduleBlock` | A | [lectura/publicación/solapes](../../src/lib/employee-schedule-service.ts) | Conservar asignaciones; no son fichajes |

## Catálogo — 4

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Catalog` | A | [CRUD de catálogos](../../src/app/api/inventario/catalogos/route.ts), [códigos](../../src/lib/product-code.ts) | Configuración de productos, no enum duplicado |
| `Product` | A | [productos](../../src/app/api/inventario/productos/route.ts), precios/recepciones/stock | Maestro compartido por contratos de lectura |
| `Supplier` | A | [proveedores](../../src/app/api/inventario/proveedores/route.ts), facturas/recepciones/gestoría | Conservar identidad comercial/fiscal |
| `SupplierProduct` | A | [asociaciones](../../src/app/api/inventario/productos/[id]/proveedores/route.ts) | Conservar relación muchos-a-muchos y referencias/precios |

## Recepciones — 2

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Receipt` | A | [alta/lista](../../src/app/api/inventario/recepciones/route.ts), vinculación documental | Conservar albarán independiente |
| `ReceiptLine` | A | [escritura anidada del albarán](../../src/app/api/inventario/recepciones/route.ts), [comparación](../../src/app/api/inventario/inventario-fisico/[id]/comparacion/route.ts) | Activa aunque no tenga alta mediante delegate propio |

## Conteos físicos — 2

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `PhysicalInventory` | A | [conteos](../../src/app/api/inventario/inventario-fisico/route.ts), comparación/valoración | Conservar cabecera de conteo |
| `PhysicalInventoryLine` | A | [líneas anidadas](../../src/app/api/inventario/inventario-fisico/route.ts), [edición](../../src/app/api/inventario/inventario-fisico/[id]/route.ts) | Conservar cantidades contadas, no saldo del ledger |

## Producción, recetas y existencias — 11

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `StockLocation` | A | [resolución de ubicación](../../src/lib/inventory-ledger.ts), seed | Maestro leído en runtime; no necesita CRUD cotidiano |
| `InventoryBalance` | A | [movimientos/saldos](../../src/lib/inventory-ledger.ts), [existencias](../../src/app/api/inventario/existencias/route.ts) | Conservar saldo transaccional |
| `InventoryTransaction` | A | [publicación/reversa](../../src/lib/inventory-ledger.ts) | Conservar cabecera e idempotencia de reversa |
| `InventoryMovement` | A | [create anidado y lectura por transacción](../../src/lib/inventory-ledger.ts) | Necesaria aunque no haya delegate directo |
| `Recipe` | A | [servicio de recetas](../../src/lib/recipe-control.ts) | Conservar identidad y borrado lógico |
| `RecipeVersion` | A | [versiones/activación](../../src/lib/recipe-control.ts), [producción](../../src/lib/production-control.ts) | Conservar snapshots históricos |
| `RecipeComponent` | A | [componentes](../../src/lib/recipe-control.ts), consumo/costes | Conservar composición versionada |
| `ProductionEntry` | A | [registro/aprobación/reversa](../../src/lib/production-control.ts) | Conservar operación de producción |
| `ProductionConsumption` | A | [consumos anidados](../../src/lib/production-control.ts), [consulta](../../src/app/api/inventario/produccion/route.ts) | Conservar teórico/real y motivos |
| `WasteReason` | A | [validación](../../src/lib/production-control.ts), [opciones](../../src/app/api/inventario/operaciones/route.ts) | Maestro leído en runtime |
| `WasteEntry` | A | [merma/reversa](../../src/lib/production-control.ts), [consulta](../../src/app/api/inventario/mermas/route.ts) | Conservar evidencia de pérdidas |

## Facturas documentales — 4

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Invoice` | A | [alta](../../src/app/api/inventario/facturas/route.ts), [conformidad](../../src/app/api/inventario/facturas/[id]/conformar/route.ts) | Activa sin nuevos pagos; conservar históricos financieros |
| `InvoiceLine` | A | [create anidado de líneas](../../src/app/api/inventario/facturas/route.ts), [detalle](../../src/app/api/inventario/facturas/[id]/route.ts) | No es tabla sin uso por carecer de delegate directo |
| `InvoiceTax` | A | [create anidado de impuestos](../../src/app/api/inventario/facturas/route.ts), [exportación](../../src/app/api/dashboard/export-gestoria/route.ts) | Conservar desglose fiscal |
| `PaymentAttachment` | A | [alta de adjunto](../../src/app/api/pagos/adjuntos/route.ts), [descarga](../../src/app/api/pagos/adjuntos/[id]/route.ts) | Pertenece al documento de factura pese al nombre/ruta actuales; no borrar al retirar pagos |

## Gestoría — 1

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `AccountingInvoice` | A | [capturas](../../src/app/api/gestoria/facturas/route.ts), [vinculación](../../src/app/api/gestoria/facturas/[id]/vincular/route.ts) | Conservar captura independiente; no duplicado de Invoice |

## Gastos, anticipos y tesorería operativa — 22

La propiedad conjunta propuesta no fusiona sus pantallas ni devuelve Gastos a Facturas.

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Creditor` | A | [acreedores](../../src/app/api/pagos/acreedores/route.ts), [servicio](../../src/lib/payments.ts) | Conservar identidad de contraparte |
| `PaymentMethod` | A | [medios](../../src/app/api/pagos/medios/route.ts), [validación de pago](../../src/lib/payments.ts) | Conservar configuración efectiva |
| `FundsAccount` | A | [cuentas](../../src/app/api/pagos/cuentas/route.ts), [pago/saldo](../../src/lib/payments.ts) | No confundir con fondo de turno |
| `ExpenseCategory` | A | [categorías](../../src/app/api/pagos/categorias/route.ts), [gastos](../../src/lib/payments.ts) | Conservar clasificación/reglas vigentes |
| `AuthorizationParameter` | G | [GET/POST y auditoría](../../src/app/api/pagos/parametros/route.ts); sin lector de valores fuera del endpoint localizado | Revisar finalidad; no afirmar que parametriza el motor actual |
| `AuthorizationRule` | A | [reglas por tramo](../../src/lib/payments.ts), administración | Sigue controlando anticipos; no eliminar por retirar autorización de gastos |
| `UserPaymentAssignment` | A | [asignaciones](../../src/app/api/pagos/asignaciones/route.ts), [permisos funcionales](../../src/lib/payments.ts) | Conservar segregación/autorización |
| `RecurringContract` | P | [FK del esquema](../../prisma/schema.prisma), [persistencia/protección de contractId](../../src/lib/payments.ts); sin CRUD/motor localizado | Primera candidata a decisión de producto; no borrado automático |
| `CurrentExpense` | A | [gastos](../../src/lib/payments.ts), [seguimiento](../../src/app/api/pagos/gastos/route.ts) | Activa y sin aprobación previa; distinta de Expense legacy |
| `Advance` | A | [anticipos](../../src/app/api/pagos/anticipos/route.ts), [autorización/aplicación](../../src/lib/payments.ts) | Conservar circuito propio |
| `PaymentSequence` | A | [upsert secuencial](../../src/lib/payments.ts) | Sin pantalla/lectura separada no significa inútil |
| `Payment` | A | [creación](../../src/lib/payments.ts), [consulta/anulación](../../src/app/api/pagos/[id]/route.ts) | Activa para gastos/anticipos; históricos de factura retenidos |
| `PaymentApplication` | A | [create anidado y agregados](../../src/lib/payments.ts), [históricos](../../src/app/api/pagos/[id]/route.ts) | Conservar destino e importes; FKs de factura antiguas necesarias |
| `PaymentApproval` | L | [include approvals en detalle](../../src/app/api/pagos/[id]/route.ts); sin productor actual localizado | Compatibilidad/reserva; mocks de pruebas no acreditan implementación |
| `FundsMovement` | A | [salidas/reversiones](../../src/lib/payments.ts), [consulta por cuenta](../../src/app/api/pagos/cuentas/route.ts) | Conservar libro de tesorería |
| `StatementImport` | A | [importación](../../src/app/api/pagos/conciliacion/importar/route.ts) | Conservar lote/hash para evitar importaciones duplicadas |
| `StatementMovement` | A | [importación/conciliación](../../src/app/api/pagos/conciliacion/route.ts), [servicio](../../src/lib/payments.ts) | Conservar conciliación bancaria documental |
| `CashCount` | A | [arqueos](../../src/app/api/pagos/caja/route.ts) | Conservar evidencia de caja chica |
| `CashReplenishment` | A | [reposiciones](../../src/app/api/pagos/caja/route.ts) | Conservar reposición, distinta del arqueo |
| `CreditorAccountChange` | A | [cambio autorizado de cuenta](../../src/app/api/pagos/acreedores/[id]/cuenta/route.ts) | Conservar separación solicitante/autorizador y evidencia |
| `MonthlyClose` | A | [cierres](../../src/app/api/pagos/cierres/route.ts), [bloqueo de periodo](../../src/lib/payments.ts) | Conservar cierre contable operativo |
| `CloseMetric` | A | [cálculo/escritura/lectura de métricas](../../src/app/api/pagos/cierres/route.ts) | Retirar P1c nuevo no elimina las demás métricas ni las antiguas |

## Encargos y cupones — 2

| Tabla | Estado | Evidencia verificable | Decisión |
|---|---|---|---|
| `Order` | A | [alta/lista](../../src/app/api/encargos/route.ts), [entrega/edición](../../src/app/api/encargos/[orderId]/route.ts) | Siguiente extracción propuesta; conservar entrega/cupón atómicos |
| `Coupon` | A | [adaptador Prisma](../../src/application/adapters/coupon-prisma-repository.ts), [dominio portable](../../src/modules/coupons/index.ts) | Piloto modular existente; conserva datos al desactivar |

## Infraestructura gestionada

Nombres de catálogo, sin consultar su contenido. No son candidatas a retirada por no tener modelos Prisma.

| Esquema | Objetos encontrados |
|---|---|
| `public` técnico | `_prisma_migrations` |
| `auth` — 27 tablas | `audit_log_entries`, `custom_oauth_providers`, `flow_state`, `identities`, `instances`, `mfa_amr_claims`, `mfa_challenges`, `mfa_factors`, `mfa_recovery_code_sets`, `mfa_recovery_codes`, `oauth_authorizations`, `oauth_client_states`, `oauth_clients`, `oauth_consents`, `one_time_tokens`, `refresh_tokens`, `saml_providers`, `saml_relay_states`, `schema_migrations`, `scim_tokens`, `scim_users`, `sessions`, `sso_domains`, `sso_providers`, `users`, `webauthn_challenges`, `webauthn_credentials` |
| `storage` — 10 tablas | `bucket_lifecycle_states`, `buckets`, `buckets_analytics`, `buckets_vectors`, `lifecycle_abandoned_artifacts`, `migrations`, `objects`, `s3_multipart_uploads`, `s3_multipart_uploads_parts`, `vector_indexes` |
| `realtime` — 3 tablas | `messages` (padre particionado), `schema_migrations`, `subscription` |
| `vault` — tabla/vista | Tabla `secrets`; vista `decrypted_secrets`, pertenecientes a `supabase_vault` |
| `extensions` — 2 vistas | `pg_stat_statements`, `pg_stat_statements_info`, pertenecientes a la extensión homónima |

Total del alcance: **108 tablas y 3 vistas**, excluidos `pg_*` e `information_schema`. La existencia de una tabla de servicio no prueba que la aplicación utilice ese producto; su mantenimiento pertenece a Supabase/extensiones.
