# Catálogo de módulos candidatos y contratos objetivo

**Propuesta**, salvo Cupones, cuyo contrato se implementa en el piloto. APIs descritas para los demás son objetivos, **no exports ya disponibles**. Se mantiene una sola base/esquema inicialmente.

Actualización documental del **31-12-2026**: incluye Personal y rectificaciones del fondo, y excluye nuevos pagos de facturas/autorización de gastos. La propiedad completa de las 66 tablas y los próximos incrementos están en la [hoja de ruta](product-roadmap-2026-12-31.md); no añade módulos/capacidades al runtime.

**Decisión posterior, 01-01-2027:** Pagos se retira de navegación, páginas operativas y catálogo runtime (`payments`/`payments.access` eliminados), bloqueando nuevas altas. No es una nueva desactivación comercial configurable ni se añade un módulo Gastos: se conservan sus servicios compartidos y el histórico. El mapa de tesorería siguiente describe responsabilidades heredadas, no un producto Pagos todavía ofrecido.

## Mapa de negocio y datos

| ID / responsabilidad y valor | Funciones y archivos actuales | Datos propios propuestos | Dependencias / dificultad real |
|---|---|---|---|
| `cash-operations`: operación de caja | shifts, fund, fund-additions, cash-tracking; fondo/rectificaciones, ShiftCard/CloseModal, empleado/fondo/historial/efectivo | Shift, ShiftClose, Expense legacy, FundAddition, FundAdditionCorrection, CashTracking, ShiftOperationalReview | Gastos actuales de pagos y producción/revisión están acoplados; extracción **alta** |
| `workforce`: personal y planificación, candidato aún fuera del catálogo runtime | empleados/**, employee-profile/schedule/team, componentes employees y perfil propio | EmployeeProfile, EmployeeDay, EmployeeVacation, EmployeePayslip, EmployeeScheduleWeek, EmployeeScheduleBlock | Identidad, auditoría y Storage; privacidad, pertenencias independientes del rol, locks/solapes y saldo único; **media/alta** |
| `catalog`: catálogo comercial | `api/inventario/{productos,proveedores,catalogos}`, product-input/code/pricing/types, suppliers, formularios/asociaciones | Product, Supplier, SupplierProduct, Catalog | Sin negocio previo obligatorio; reglas fiscales/códigos/excepción nominal deben configurarse; **media** |
| `receipts`: recepción de compras | `api/inventario/recepciones`, reception-input/receptions/receipt-amounts, ReceiptForm/Panel | Receipt, ReceiptLine, revisión | Obligatoria catálogo; vínculo factura opcional objetivo, actualmente FK directa; **media** |
| `physical-inventory`: conteo y consumo estimado | `api/inventario/inventario-fisico`, physical-inventory-*, panel y venta-inventario | PhysicalInventory/Line | Catálogo y lectura de recepciones obligatorias para comparación actual; **media** |
| `production`: transformación y pérdidas | recetas/produccion/mermas/existencias/operaciones; recipe-control/costing, production-control/calculations, inventory-ledger | Recipe/Version/Component, StockLocation, InventoryBalance/Transaction/Movement, ProductionEntry/Consumption, WasteReason/Entry | Catálogo obligatorio; caja opcional objetivo para turno, actual integración fuerte; **alta** |
| `invoices`: documento operativo y conformidad | inventario/facturas, invoices.ts, InvoiceForm/Panel y adjuntos privados | Invoice, InvoiceLine, InvoiceTax, PaymentAttachment | Catálogo obligatorio; vínculos a recepción/captura e historia financiera conservados. No pagos nuevos de facturas; **alta** |
| `accounting`: captura fiscal y cotejo | gestoria/facturas/proveedores/export; accounting-invoices/reconciliation, formularios/paneles | AccountingInvoice | Captura manual independiente; puente opcional a catálogo/recepciones/facturas, actualmente transacción conjunta; **media/alta** |
| Tesorería heredada, `payments` retirado del catálogo runtime | pagos/**, payments.ts/http, CurrentExpenseForm/Tracking; PaymentsPanel eliminado | Creditor, PaymentMethod, FundsAccount, ExpenseCategory, AuthorizationParameter/Rule, UserPaymentAssignment, RecurringContract, CurrentExpense, Advance, PaymentSequence, Payment/Application, FundsMovement, StatementImport/Movement, CashCount/Replenishment, CreditorAccountChange, MonthlyClose/CloseMetric | Gastos ya pagados al anotarlos; sin nueva ejecución ni deuda derivada. Se conserva histórico/mantenimiento, dependencias de caja/Facturas y controles de anticipos; no borrar tablas incidentalmente |
| `orders`: agenda de encargos | encargos/**, useOrders/useOrderFilters, tipos y UI orders, orders-client | Order | Cupones opcional; identidad referenciada por ID, sin caja ni catálogo obligatorios; **baja/media** |
| `coupons`: incentivo tras entrega | cupones/**, coupons/coupon-validation/coupon-automation, UI coupons, campana y badge | Coupon | Encargos obligatorio **en la integración Fans**; dominio puede usar un repositorio que aporte otro origen de entrega; **media**, piloto |

Identidad User/Passkey/WebAuthnChallenge y seguridad/auditoría AuthenticationRateLimit/AuditEvent permanecen en el núcleo técnico del anfitrión, no en un módulo comercial vendible. Informes/dashboard/OCR compartido son composición/adaptadores, no paquetes por defecto.

## Dependencias objetivo

```mermaid
flowchart TD
  Recepciones --> Catalogo
  Conteos --> Catalogo
  Conteos --> Recepciones
  Produccion --> Catalogo
  Facturas --> Catalogo
  Cupones --> Encargos
  Produccion -. contexto de turno .-> Caja
  Facturas -. albaranes .-> Recepciones
  Gestoria -. conciliacion .-> Facturas
   Pagos -. consulta de aplicaciones históricas .-> Facturas
  Caja -. gastos corrientes .-> Pagos
```

Flechas sólidas: requisito de composición propuesto; discontinuas: integración opcional que debe encapsularse antes de vender combinaciones. No significan imports internos permitidos. El catálogo implementado **solo permite desactivar cupones en Fans**; el resto de esta separación aún no está ejecutada.

## Contratos objetivo por módulo

Todos reciben contexto de cliente resuelto por el anfitrión, actor/permiso evaluado en servidor y entradas validadas. No reciben Request, Session, PrismaClient global o componentes Next como API de negocio.

| Módulo | API pública propuesta / entradas → salidas | Configuración / permisos / anfitrión |
|---|---|---|
| Caja | `openShift`, `updateRevenue`, `closeShift`, `reopenShift`, `addFunds`, `previewFundCorrection`, `correctFundAddition`, `classifyCash`; comandos monetarios/revisión → turno/fondo | Locks, revisión de impacto y consumo único; propietario/gestor y socio al reabrir; rutas actuales y OCR en anfitrión |
| Personal | Consulta/cambio de perfil, planificación/publicación semanal, confirmación de festivo y documentos privados | Propiedad SQL, alta/equipos, vacaciones/compensación únicas, auditoría/Storage/RRHH; no caja ni cambios de rol implícitos |
| Catálogo | `createProduct`, `updateProduct`, `suggestCode`, `findDuplicates`, `manageSupplier`, `assignSupplier`, consultas de producto/proveedor | Tipos, catálogos y pricing actuales; permisos de gestión/borrado explícitos; repositorio mantiene unicidad |
| Recepciones | `registerReceipt`, `editReceipt`, `reviewReceipt`, `deleteReceipt`, `listReceipts`; líneas/proveedor/version → documento | Lector público de catálogo, estado de vínculo aportado por integración; permisos actuales; OCR es adaptador |
| Conteos | `recordCount`, `editCount`, `compareCount`, `deleteCount` → conteo/comparación | Periodo y unidades; catálogo/recepciones por contrato de lectura; DELETE administrador |
| Producción | `saveRecipe`, `activateRecipe`, `recordProduction`, `approveProduction`, `recordWaste`, `adjustBalance`, `reverse` | Tolerancia/ubicación, contexto operativo y costes; gestores/propietario; transacción explícita en adaptador |
| Facturas | `saveDraft`, `compareReceipts`, `confirmInvoice`, `resolveIssue`, `deleteInvoice`, consulta documental/histórica | Identidad fiscal/configuración, versión y adjunto; no restaura pago de facturas |
| Gestoría | `captureInvoice`, `editCapture`, `suggestMatches`, `linkReceipts`, `linkInvoice`, `unlink` | Cálculo fiscal; gestión contable; puentes transaccionales opcionales en anfitrión |
| Gastos y mantenimiento de tesorería heredada, no módulo Pagos ofertado | `createExpense`, `editExpense`, `voidExpense`, `authorizeAdvance`, `voidPayment`, `reconcile`, `countCash`, `closePeriod`; `createPayment` solo rechaza | Gastos sin segundo registro de pago; conservar permisos, reglas, históricos y dependencias sin introducir otro módulo comercial; cobro SaaS ajeno |
| Encargos | `createOrder`, `editOrder`, `setPaid`, `setDelivered`, `deleteOrder`, consultas | Destinos y permisos actuales; callback transaccional de entrega opcional, sin importar implementación de cupones |
| Cupones | `createCouponModule`, métodos `issueForOrder`, `pending`, `share`, `lookup`, `redeem`; helpers/tipos/error por `index.ts` | Repositorio explícito, reloj, generador, descuento y comprobador de capacidad; permiso de gestión para compartir y privacidad de pendientes |

**Versiones:** mientras se migra, todos los módulos se integran en la versión del monolito/lockfile (Next 16.5.3, React 19.2.4, Prisma 7, TS 5; instantánea 31-12-2026). No se promete compatibilidad independiente todavía. Cupones no tiene dependencias runtime externas; se comprueba por compilación aislada con TS 5/ES2020. Su contrato inicial es interno v1, sin publicación de paquete.

## Datos, desactivación, instalación y pruebas

- **Todos:** desactivar conserva tablas e historial, bloquea operaciones y oculta accesos solo cuando se haya migrado su enforcement. Reactivar no ejecuta seed ni reescribe datos. Antes de desactivar un requisito se rechaza la composición inválida, no se activa otro módulo silenciosamente.
- **Caja/pagos/facturas:** retirada comercial no anula documentos ni fondos. Necesitan política de consulta/regularización de históricos antes de comercializarlos; no se implementa una supuesta baja «segura» ahora.
- **Producción:** conservar versiones/movimientos y enlaces a turnos aun desactivada. **Catálogo/recepciones/conteos:** conservar IDs e historia, no publicar movimientos retroactivos.
- **Gestoría:** conservar OCR/vínculos y permisos sobre documentos retenidos. **Encargos:** su FK cascade con Coupon debe revisarse antes de permitir eliminación cruzada con cupones desactivados.
- **Cupones piloto:** sin navegación, consultas, emisión, compartición o canje; vigencias siguen transcurriendo; sin emisión retroactiva al reactivar. Borrado de encargo con cupón retenido se bloquea mientras cupones está desactivado.

**Instalación objetivo de cada módulo:** añadir su fuente/API pública → configurar requisitos y capacidades → proporcionar repositorio/adaptadores y permisos → componer rutas/UI → aplicar únicamente migraciones revisadas necesarias → ejecutar contrato y regresión → habilitar. Solo Cupones tiene guía ejecutable de [extracción](extracting-coupons.md); para los demás estos pasos dependen de la migración de sus acoplamientos, no de copiar carpetas.

**Pruebas por límite:** caja/fondo y propagación; catálogo/códigos/precios/referencias; recepción/duplicados/revisión; conteos/unidades/periodo; producción/snapshots/saldo/reversa; facturas/conformidad/éxito parcial; gestoría/idempotencia/vínculos; pagos/segregación/saldos/locks; encargos/propiedad/toggles; cupones/ciclo completo/canje condicional/capacidad. Cada uno necesita además tests de HTTP/serialización, desactivación y adaptador con sus constraints; los tests de memoria no prueban SQL real.
