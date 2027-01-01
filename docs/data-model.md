# Modelo de datos y persistencia

Fuente contractual: [schema.prisma](../prisma/schema.prisma) y las [migraciones](../prisma/migrations), **65 modelos y 48 migraciones versionadas**. Cliente generado en `src/generated/prisma`; acceso con [PrismaPg](../src/lib/prisma.ts). **PaymentApproval retirada del esquema y de Supabase con autorización el 01-01-2027**: 48 completas, 0 pendientes/sin resolver; intento fallido previo conservado como revertido y 47 anteriores intactas. Resto del catálogo/permisos/enums comprobado por ambas conexiones, no certificación fila a fila. [Aplicación y límites](audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada). Otras aplicaciones autorizadas: perfil laboral 28-12, calendario 29-12, REGISTERED/contador 30-12 y equipos/pertenencias/rectificaciones del fondo 31-12-2026. Backend del contador apagado por defecto. Otros destinos requieren comprobación propia. [Mantenimiento](maintenance.md).

## Relaciones por dominio

```mermaid
erDiagram
  User ||--o{ Shift : crea
  User ||--o| EmployeeProfile : perfil
  EmployeeProfile ||--o{ EmployeeDay : jornadas
  EmployeeProfile ||--o{ EmployeeVacation : vacaciones
  EmployeeProfile ||--o{ EmployeePayslip : nominas
  EmployeeProfile ||--o{ EmployeeScheduleBlock : plan
  EmployeeScheduleWeek ||--o{ EmployeeScheduleBlock : publica
  Shift ||--o| ShiftClose : ticket
  Shift ||--o| ShiftOperationalReview : revisa
  FundAddition ||--o{ FundAdditionCorrection : rectifica
  Shift o|--o{ FundAdditionCorrection : incorpora
  Shift ||--o{ CurrentExpense : gastos
  Supplier ||--o{ Receipt : entrega
  Receipt ||--|{ ReceiptLine : contiene
  Invoice o|--o{ Receipt : agrupa
  Invoice ||--o{ InvoiceLine : detalla
  Invoice ||--o{ InvoiceTax : tributa
  Invoice o|--o| AccountingInvoice : vinculo
  Supplier ||--o{ SupplierProduct : asocia
  Product ||--o{ SupplierProduct : asocia
  Product ||--o| Recipe : resultado
  Recipe ||--|{ RecipeVersion : versiona
  RecipeVersion ||--|{ RecipeComponent : componentes
  RecipeVersion o|--o{ ProductionEntry : utiliza
  InventoryTransaction ||--|{ InventoryMovement : publica
  FundsAccount ||--o{ Payment : financia
  Payment ||--|{ PaymentApplication : aplica
  Order ||--o| Coupon : genera
```

La cardinalidad del diagrama representa uso habitual; la nulabilidad y las restricciones exactas están en Prisma/SQL. No inferir del diagrama que siempre existe al menos una línea en una tabla.

## Diccionario completo de modelos

### Identidad y caja

| Modelo | Datos, relaciones y restricciones relevantes |
|---|---|
| `User` | ID cuid, email único, hash contraseña, nombre, rol y `authVersion`; origen de registros/auditoría. No exponer hash ni passkeys desde listados |
| `Passkey` | Credencial única, clave pública, contador BigInt, transportes serializados y usuario; cascade al eliminar usuario |
| `WebAuthnChallenge` | Challenge único, propósito, usuario opcional, caducidad/consumo y token de acceso opcional; índices propósito/usuario/expiración |
| `AuthenticationRateLimit` | Contador efímero solo servidor por hash SHA-256 de clave de límite, sin email/IP en claro ni FKs de usuarios/negocio; expiración TIMESTAMPTZ indexada. Upsert atómico, contador acotado y limpieza de hasta 100 expiradas por petición. RLS y sin grants cliente. Migración aplicada/verificada en la base configurada; uso aplicativo solo con backend postgres activado, todavía no activado |
| `Shift` | Fecha/franja única; ingresos efectivo/bancos, gasto agregado legacy, apertura/cierre, estado y creador. SQL parcial: un ABIERTO global |
| `ShiftClose` | Uno por turno; número/TPV, fechas de apertura/cierre, ventas brutas/netas, devoluciones/descuentos, medios e IVA 4/10, observación y confirmador. Identidad de cierre TPV/número única en SQL |
| `Expense` | Gasto legacy de turno: proveedor e importe; alta retirada de API, edición/borrado siguen |
| `FundAddition` | Aportación positiva, descripción, autor/fecha; forma parte del cálculo de apertura |
| `FundAdditionCorrection` | Rectificación separada con depósito, revisión positiva única por depósito, anterior/nuevo/diferencia Decimal(10,2), motivo y actor/fecha. Importes positivos, diferencia no cero e igual a nuevo−anterior; motivo 3–500. `appliedShiftId` opcional marca incorporación única al turno actual/siguiente, no al histórico original; índices pendientes/actor, FKs restrict. RLS sin políticas ni grants cliente/públicos. Migración aplicada/verificada con autorización, sin filas financieras consultadas o de prueba |
| `CashTracking` | Uno por turno; destino de efectivo y autor. No es movimiento de cuenta ni depósito externo |
| `Order` | Cliente, teléfono, entrega, observaciones/destino, pagado/entregado, fecha de entrega efectiva y creador; sin importe |
| `Coupon` | Código y orderId únicos, descuento, envío/reintentos, activación/caducidad, uso/usuario; cascade con encargo |

### Perfil laboral

| Modelo | Datos, relaciones y restricciones relevantes |
|---|---|
| `EmployeeProfile` | Un perfil por usuario; fecha de entrada DATE, creación/versión y `teams: EmployeeTeam[]` de planificación independiente del rol. `[]` conserva equipo habitual; selección explícita de uno/dos distintos, sin nulos. Columna aplicada/verificada con autorización el 31-12-2026. FK restrict para conservar histórico. No se crea desde la fecha de cuenta |
| `EmployeeDay` | Único perfil/fecha; horario previsto como texto, trabajado, festivo/nombre y notas visibles. No referencia turnos de caja ni calcula horas |
| `EmployeeVacation` | Periodo inclusivo, notas y anulación lógica `cancelledAt`; CHECK fin ≥ inicio. Solapamientos/trabajo incompatibles se comprueban con bloqueo por empleado |
| `EmployeePayslip` | Perfil, mes/año, nombre/clave aleatoria privada, tamaño, responsable de subida y retirada lógica; clave única, índices por perfil/periodo, CHECK periodo/tamaño |
| `EmployeeScheduleWeek` | Equipo `EmployeeTeam` (COFFEE_SHOP/BAKERY), único equipo/lunes DATE, revisión positiva, fechas festivas (hasta 7), publicación; CHECK lunes. No guarda borradores compartidos |
| `EmployeeScheduleBlock` | Semana/perfil/fecha, entrada/salida como minutos de reloj local. CHECK `0 ≤ entrada < salida ≤ 1440`; único semana/perfil/fecha/entrada, índice perfil/fecha. No prueba asistencia |

Las seis tablas declaran RLS sin políticas cliente y revocación `anon`/`authenticated` donde existen esos roles. Bloques de la semana actual se sustituyen al publicar; `AuditEvent` conserva antes/después con actor. Solapamientos/fechas de semana/ausencias se validan en aplicación bajo locks compartidos; no son exclusiones SQL para escritores externos. No se añade entidad/contabilidad de pagos. [Flujo](flows/employee-profile.md).

**Ampliación del 31-12-2026:** perfil completo admite roles EMPLOYEE y BAKERY sin cambiar las tablas de perfiles/jornadas/vacaciones/nóminas. Migración `20261231010000_add_employee_schedule_teams` **aplicada y verificada con autorización posterior en la base configurada**: añade enum/columna de equipo con default Cafetería, conserva semanas/bloques/IDs/revisiones y sustituye el índice único por `(team, startsOn)`. No hay SQL de modificación de filas laborales ni grants/políticas nuevos. Las 45 migraciones versionadas están completas, sin pendientes/fallidas y con checksums correctos; índice/default/constraints y RLS/permisos comprobados por ambas conexiones, SELECT `LIMIT 0` sin filas laborales. No acredita despliegue ni publicación real de horarios.

**Pertenencia múltiple posterior, código local:** `20261231020000_add_shared_employee_teams` añade solo el array de perfil con default vacío y CHECK; **aplicada/verificada con autorización posterior** en la base configurada: 46 migraciones completas, sin pendientes/fallidas, checksums correctos. Ambas conexiones verifican nueva columna/constraint, RLS/grants privados y preservación de columnas anteriores, constraints/FKs e índices, sin leer filas laborales (`LIMIT 0`). Un único perfil conserva documentos/vacaciones/jornadas en ambos equipos y los bloques siguen perteneciendo a su semana/equipo de origen. Publicaciones comparten lock por persona y rechazan solapes entre equipos; no hay exclusión SQL para escritores externos. [Activación y coordinación de despliegue](flows/employee-profile.md#pertenencia-múltiple-31-12-2026-aplicada).

### Catálogo, compras y contabilidad

| Modelo | Datos, relaciones y restricciones relevantes |
|---|---|
| `Catalog` | Tipo/valor únicos, descripción, activo y prefijo único nullable; no es enum PostgreSQL |
| `Supplier` | NIF único, denominaciones/contacto/dirección, IBAN y condiciones, categoría/rating/estado, creador |
| `SupplierProduct` | Relación proveedor/producto única, referencia/coste/plazo/pedido mínimo, principal y activa; cascade de ambos |
| `Product` | Código único; tipo/familia/sección/unidades, flags derivados, factores compra/venta, costes y precios/márgenes, IVA separado, stock/lotes, conservación/alérgenos, estado y ejemplo |
| `Receipt` | Proveedor/código únicos, fecha recepción, transporte, notas, receptor; factura opcional y revisión/usuario. Editar contenido elimina revisión |
| `ReceiptLine` | Producto opcional o descripción/IVA genérico, cantidad, precio, envases, lote/vencimiento. Cascade de recepción; producto restrict |
| `Invoice` | Proveedor/serie/número únicos y acreedor/número únicos; datos fiscales, líneas/impuestos, totales/descuentos, entidad/tipo, workflow, conformado/retenido, pago legacy/actual y alertas |
| `InvoiceLine` | Tipo PRODUCTO/PRODUCTO_GENERICO/CARGO, producto opcional, descripción, cantidad/precios/descuento/base/IVA/total; cascade de factura |
| `InvoiceTax` | Tipo, porcentaje, base/cuota; cascade de factura; no asumir que todo es IVA |
| `AccountingInvoice` | Fecha/proveedor/NIF/número/concepto, bases/cuotas exenta/21/10/4/2 y JSON otros IVA, IRPF/total, origen/ocrText/alertas; entidad/tipo y conciliación. `inventoryInvoiceId` único nullable; supplier/vínculo/usuario de vínculo SetNull |
| `PhysicalInventory` | Fecha real de conteo única, notas y creador; unicidad mensual solo comprobada en aplicación |
| `PhysicalInventoryLine` | Inventario/producto únicos, dos cantidades y observaciones; cascade del inventario |

### Recetas y libro de existencias

| Modelo | Datos, relaciones y restricciones relevantes |
|---|---|
| `StockLocation` | Código único, entidad/nombre/activo; ubicación operativa actual CAFETERIA |
| `InventoryBalance` | Ubicación/producto únicos, cantidad acumulada; saldo materializado |
| `InventoryTransaction` | Tipo, ubicación, fecha efectiva/creación, autor/referencia/motivo; `reversalOfId` único autorrelacionado |
| `InventoryMovement` | Transacción/producto únicos; cantidad firmada no cero, coste opcional; cascade de transacción |
| `Recipe` | Un producto resultado por receta; `deletedAt` para borrado con historia |
| `RecipeVersion` | Receta/número únicos, estado/vigencias, tolerancia y coste congelado; SQL parcial una ACTIVE por receta |
| `RecipeComponent` | Versión/producto componente únicos; cantidad por unidad y coste snapshot |
| `ProductionEntry` | Producto/cantidad, receta versión opcional, turno opcional, motivo excepción/fuera de turno, estado, ubicación/movimiento opcional; aprobador/reversor |
| `ProductionConsumption` | Producción/componente únicos, teórico/real, exceso de tolerancia y motivo |
| `WasteReason` | Código único, nombre, activo |
| `WasteEntry` | Producto/cantidad/motivo/notas, turno opcional y motivo fuera de turno; transacción única obligatoria y reversor |
| `ShiftOperationalReview` | Un registro por turno, producción/merma revisadas, confirmador/fecha; no se borra al reabrir |

### Pagos

| Modelo | Datos, relaciones y restricciones relevantes |
|---|---|
| `Creditor` | Código único, tipo/NIF/nombre/contacto, últimos dígitos bancarios, estado; supplierId único opcional |
| `PaymentMethod` | ID de negocio, tipo, cuenta requerida, conciliable, límite y estado |
| `FundsAccount` | ID de negocio, entidad/tipo, responsable, últimos 4 bancarios, saldo teórico/fondo fijo/estado |
| `ExpenseCategory` | Código único, descripción, reglas de acreedor y activa |
| `AuthorizationParameter` | Entidad/código/versión únicos, valor decimal/texto, vigencia/activo y modificador |
| `AuthorizationRule` | Tramo importe, función, entidad/vigencia/versión y modificador; índice no equivale a exclusión de solapamiento |
| `UserPaymentAssignment` | Usuario/entidad opcional/función, activo y vigencia; cascade de usuario |
| `RecurringContract` | Acreedor/categoría/entidad, esperado/tolerancia, fechas, autorizador; no implica cron de generación |
| `CurrentExpense` | Devengo/categoría/acreedor/contrato opcionales, entidad/importe/concepto/justificante, turno opcional SetNull, solicitante/estado; aprobador/rechazo conservados para histórico. Alta/edición en servicio usa REGISTERED sin aprobación |
| `Advance` | Acreedor, entidad, fecha, importe/aplicado, solicitante/autorizador y estado de gasto |
| `PaymentSequence` | Contador por entidad, usado para número de pago |
| `Payment` | Entidad/número únicos; fecha/acreedor/medio/cuenta, importe total, ejecutor, estado/conciliación/anulación y autorización excepcional |
| `PaymentApplication` | Un destino lógico factura/gasto/anticipo e importe positivo; cascade de pago. CHECK SQL exactamente una FK no nula |
| `FundsMovement` | Cuenta/entidad/tipo/importe firmado, creador/referencia, paymentId único opcional |
| `StatementImport` | Cuenta, nombre/hash/rango fechas y autor; SQL único cuenta/hash |
| `StatementMovement` | Importación/cuenta/fecha/descr./referencia/dirección/importe, estado y reconciliador; paymentId único opcional; cascade de importación |
| `CashCount` | Caja, custodio/verificador, contado/justificantes/fondo/diferencia/estado |
| `CashReplenishment` | Caja, arqueo opcional único, importe/justificado, creador/estado |
| `CreditorAccountChange` | Acreedor, últimos dígitos previos/nuevos, motivo, solicitante/autorizador/canal, estado |
| `PaymentAttachment` | Factura, clave Storage única, nombre/MIME/tamaño, subidor; cascade de factura; SQL exige factura no nula |
| `MonthlyClose` | Entidad/año/mes únicos; estado, notas/fecha/usuario |
| `CloseMetric` | Cierre/código únicos; cantidad/importe/porcentaje, cascade de cierre |

`CurrentExpenseStatus.REGISTERED` mapea a `REGISTRADO`: [migración aditiva](../prisma/migrations/20261230000000_register_current_expenses_without_authorization/migration.sql) aplicada/verificada con autorización el 30-12-2026 en la base configurada (43 migraciones al día, checksums correctos). No cambia filas ni defaults históricos ni elimina valores usados por Advance. Los gastos anteriores pendientes/autorizados se interpretan como registrados en el circuito nuevo; no se convierten rechazos en pagables ni se borra auditoría. [Activación](flows/payments.md#activación-del-estado-registrado).
| `AuditEvent` | Actor opcional, acción/tipo/id/entidad, antes/después JSON y fecha; índices por registro y entidad |

**Pagos de facturas retirados (sin cambio de esquema):** Invoice conserva fecha/importe/estado de pago y relaciones con PaymentApplication para historia; no borrar columnas, enum INVOICE ni FKs. Nuevos pagos solo de gastos/anticipos; altas documentales dejan fecha/importe nulos y editar no escribe campos históricos. P1c `null` en nuevos indicadores/cierres; CloseMetric ya admite nulos, sin reescribir métricas anteriores. [Flujo](flows/payments.md#pagos-de-facturas-retirados).

**Retirada gradual (01-01-2027):** A1 elimina la lectura runtime de `PaymentApproval` y conserva `approvals: []`. La fase definitiva autorizada retira el modelo, sus dos relaciones y la tabla real vacía: 65 modelos/48 migraciones completas en la base configurada. Se preserva un intento fallido como revertido, sin reescribir las 47 originales ni cambiar el SQL protegido. Se conservan campos históricos de exceso y pagos/aplicaciones/movimientos/auditorías. `AuthorizationParameter`, `AuthorizationRule` y `RecurringContract` no cambian. [Plan/evidencia](audits/table-retirement-rollout-2027-01-01.md#aplicación-completada-incidencia-y-resolución-conservada).

## Precisión, JSON y traducción de esquema

- Caja histórica `Decimal(10,2)`; documentos/pagos normalmente `(12,2)`; saldos `(14,2)`.
- Stock `(14,4)`; componentes y consumos `(14,6)`; factores `(12,6)`.
- Costes/precios de catálogo `(10,4)`, márgenes/IVA normalmente `(5,2)`.
- `otherVatTaxes`, alertas y snapshots de auditoría son JSON: comprobar sus lectores, no asumir esquema relacional ni strings uniformes.
- `@map` en enums y las migraciones de renombrado explican nombres/valores históricos españoles en SQL antiguo. El esquema actual no declara `@@map` de modelos. **No** deducir nombres de tabla actuales de una migración aislada ni usar traducciones manuales en SQL nuevo.
- Prisma transforma escrituras a mayúsculas con [uppercase.ts](../src/lib/uppercase.ts), excluyendo identificadores, URLs, emails, hashes, claves, enums técnicos y otros campos definidos. También gestiona filtros/update operators; consultar implementación antes de cambiar una excepción.

## Restricciones SQL que Prisma no cuenta completamente

Además de unique/FK declaradas:

- Índices parciales: turno abierto único y receta activa única.
- Cantidad de movimiento no cero; producción/merma positivas; tolerancia 0–100; fin de vigencia posterior al inicio.
- Componentes positivos y consumos no negativos; motivo para registros sin turno.
- Aplicación de pago con exactamente un destino e importe positivo; pago/gasto positivos.
- Fondo fijo consistente con caja chica; adjunto con factura obligatoria.
- Recepción: línea de catálogo o genérica mutuamente coherente.
- Importación de extracto única cuenta/hash; reposición única por arqueo.

Una validación de aplicación previa a `create` no reemplaza estos controles concurrentes. Tampoco una restricción implica que la UI gestione bien su error.

## RLS y almacenamiento

Migraciones habilitan RLS para identidad, recepciones/líneas, gestoría y tablas de producción. No se encontraron políticas `CREATE POLICY` en el SQL versionado. El acceso principal es **servidor PostgreSQL con Prisma**, no Supabase Auth/Data API; no asumir que `auth.uid()` corresponde al ID de Auth.js.

**Contraste remoto de catálogo, 31-12-2026 (`4bb15ca`):** las 66 tablas de aplicación y sus 752 columnas escalares están presentes sin nombres adicionales/faltantes; `public` añade únicamente `_prisma_migrations`. 47 migraciones correctas, 129 FKs validadas y 219 índices públicos válidos/listos. Lecturas de catálogo por conexiones runtime/CLI, sin filas del negocio.

La cobertura de acceso no está cerrada: **41 tablas públicas sin RLS con grants a roles cliente** (40 de aplicación + historial Prisma); otras 15 tienen RLS pero conservan grants cliente y 11 tienen RLS sin esos grants. No se probó exposición HTTP de la Data API ni se alteraron permisos. El runtime configurado conserva CRUD y acceso por propiedad/BYPASSRLS. Las comprobaciones anteriores de tablas laborales/contadores no certificaban el resto. [Auditoría y remediación propuesta](audits/database-and-product-2026-12-31.md#a-01--alta-grants-de-cliente-y-cobertura-rls).

Pendiente: configuración efectiva de exposición Data API, consumidores externos y remediación de grants/RLS aprobada/ensayada; no confundir esta comprobación de catálogo con validación de seguridad de todo el servicio o del contenido de buckets.

Los originales adjuntos de factura operativa van al bucket privado `payment-documents`; `PaymentAttachment` contiene metadatos/clave. Las nóminas usan un depósito privado independiente `employee-documents`, con claves solo servidor y descarga autenticada por propietario/gestor; retirada lógica retiene objetos privados. Fotos de ticket, albarán y captura contable **no** se conservan; `ocrText` contable sí. El borrado de factura intenta limpiar Storage después del commit: puede quedar un archivo huérfano.

Volver: [índice](README.md) · [reglas](business-rules.md) · [integraciones](integrations.md).
