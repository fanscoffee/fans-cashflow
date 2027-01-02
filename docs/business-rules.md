# Reglas de negocio verificadas

## Identidad, roles y pagos

Fuente: [roles.ts](../src/lib/roles.ts), [database-enums.ts](../src/lib/database-enums.ts), [payments.ts](../src/lib/payments.ts).

| Código en aplicación | Etiqueta/valor SQL | Uso |
|---|---|---|
| `ADMIN` | Admin | Gestión de usuarios; respaldo de funciones de pago |
| `PARTNER` | SOCIO | Dashboard y gestión; único rol de reapertura de turno |
| `EMPLOYEE` | EMPLEADO | Turno propio, registrar recepciones, encargos y verificar cupones |
| `BAKERY` | OBRADOR | Encargos/cupones y perfil laboral propio; no operaciones de turnos ni producción |

No existe una matriz universal de permisos: las lecturas de catálogo son más amplias que sus escrituras. El borrado de producto/proveedor acepta ADMIN o un PARTNER cuyo nombre coincide con un literal de negocio en `canDeleteInventoryItems`; se omite deliberadamente ese nombre en documentación.

`userHasPaymentFunction` consulta asignación activa con entidad específica o global y fechas vigentes. ADMIN tiene respaldo. PARTNER tiene respaldo para registrar/solicitar/autorizar/ejecutar/conciliar mientras no exista **ninguna asignación activa de esa función**, incluso de otra entidad; no tiene respaldo para administrar. `requireAmountAuthorization` exige una regla vigente para `AUTHORIZE`, tramo `[amountFrom, amountTo)` y entidad específica/global.

## Turnos y fondo

Fuente: [API turnos](../src/app/api/shifts/route.ts), [PATCH](../src/app/api/shifts/[shiftId]/route.ts), [fund.ts](../src/lib/fund.ts), [shift-fund.ts](../src/lib/shift-fund.ts).

- Franjas: strings exactos `"mañana"`/`"tarde"`; estados `"ABIERTO"`/`"CERRADO"`.
- Un turno abierto **global**, no uno por usuario. Único por fecha/franja. No se impone en servidor que EMPLOYEE use la fecha actual: la restricción observada está en el input `readOnly`.
- Apertura = último `closingFund` por `createdAt` + aportaciones posteriores a `closedAt ?? createdAt`, o desde época si no hay turno, + diferencias de rectificaciones pendientes.
- Con turno abierto, una aportación incrementa tanto `openingFund` como `closingFund` de ese turno; no se suma de nuevo al siguiente.
- Fondo final = apertura − suma `Expense.amount` − suma `CurrentExpense.amount` cuyo estado no sea `VOID`. **Pendientes y rechazados también descuentan**.
- El cierre no suma las ventas al fondo. `closingFund` recibido del cliente no es autoridad: el servidor recalcula.
- Cierre con ticket exige identificación, fechas e importes no negativos, revisión de producción y mermas. Fechas sin zona se interpretan en `Europe/Madrid`. Para primer ticket: misma fecha de turno, cierre no anterior a apertura ni más de 15 minutos futuro.
- Descuadre si `|cash−cashSales| > 0.009` o `|caixa+santander−cardSales| > 0.009`; requiere observación, no impide cierre con motivo.
- La UI exige OCR completado para primer cierre normal; el servidor no recibe ni conserva foto. La alternativa «sin información» cierra con revisión operativa y sin crear ticket.
- Solo PARTNER puede reabrir; no puede haber turnos creados después del objetivo. La revisión operativa no se elimina al reabrir: producción/mermas del turno siguen bloqueadas.
- Recalcular un gasto propaga la diferencia de fondo final a apertura/cierre de todos los turnos posteriores por creación.
- Rectificar depósito es distinto de editar un gasto: conserva aporte original y añade diferencia auditada al saldo actual. Con abierto ajusta apertura/final; sin abierto se suma al disponible y se incorpora una sola vez al abrir/reabrir, con FK al turno. **No reescribe cierres anteriores, ventas ni gastos**. Solo gestores; motivo y revisión de importe/fondo/turno obligatorios. Puede mostrar déficit real, sin ocultarlo ni registrar retirada ficticia. [Flujo y activación](flows/shifts-fund.md#corregir-una-aportación).

## Productos, códigos y precios

[product-types.ts](../src/lib/product-types.ts), [product-code.ts](../src/lib/product-code.ts), [product-pricing.ts](../src/lib/product-pricing.ts), [product-input.ts](../src/lib/product-input.ts).

- Tipos soportados: MP, IN, SE, PT, RV. Los flags comprable/elaborado/vendible se derivan en servidor; `hasRecipe` depende de receta activa, no de un checkbox.
- Código `TT-FFF-NNN`: tipo de 2 letras, prefijo de familia de 3 letras, correlativo 001–999 por combinación. Catálogos de tipo y familia deben estar activos; SE exige prefijo `SEM`.
- Código, tipo y familia son inmutables en PATCH. GET de código propone, no reserva; alta recalcula y reintenta colisión hasta 3 veces.
- Posible duplicado por descripción de al menos 3 caracteres contenida sin distinguir caso, o EAN exacto de al menos 3; devuelve hasta 10. Alta requiere confirmación si existen candidatos; no es deduplicación automática.
- Coste por unidad base = coste compra / factor compra-a-base positivo. Para pricing, si no hay factor válido se usa coste compra; preparados usan coste de receta.
- Margen es **sobre venta sin IVA**, no recargo sobre coste:
  - PVP objetivo sin IVA = `coste / (1 − margen/100)`.
  - PVP objetivo con IVA = anterior × `(1 + IVAventa/100)`.
  - Método MARGEN aplica objetivo; FIJO aplica precio introducido.
  - Beneficio unidad = PVP sin IVA − coste; margen real = beneficio/PVP sin IVA × 100.
  - Desviación = margen real − objetivo, en puntos porcentuales.
- Redondeo monetario de pricing a 4 decimales; margen a 2. Falta de datos → `null`/«FALTAN DATOS», no cero asumido.
- Diagnóstico con datos: pérdida si margen negativo; desviación `<−15` muy por debajo, `<−5` por debajo, `<−2` ajustado, `≤5` en objetivo y resto por encima. Sin objetivo, margen calculado si puede calcularse.

## Recepciones y conteos

[reception-input.ts](../src/lib/reception-input.ts), [receptions.ts](../src/lib/receptions.ts), [receipt-amounts.ts](../src/lib/receipt-amounts.ts), [conteos API](../src/app/api/inventario/inventario-fisico/route.ts).

- Recepción única por proveedor/código. 1–500 líneas; cantidad positiva, precio sin IVA no negativo, transporte no negativo, elementos entero positivo.
- Producto de catálogo debe ser comprable y asociado al proveedor. La lista filtra activo; la validación de escritura no comprueba todos los mismos flags de estado/relación.
- Línea genérica: `productId: null`, descripción obligatoria ≤500 e IVA 0–100; no crea producto ni stock. Catálogo no admite campos genéricos.
- `packageCount` informa bandejas/envases en productos por peso, no multiplica cantidad recibida.
- `ReceiptAmounts`: base = cantidad × precio sin IVA; IVA desde producto compra/legacy o genérico; transporte separado. La utilidad suma transporte **sin aplicar IVA de transporte**. El formulario OCR conserva bruto de preparación en memoria y puede mostrar un total distinto al persistido.
- Revisar recepción registra fecha/usuario con comparación de `updatedAt`; marcar revisión mantiene la versión de contenido. Editar resetea revisión. Factura vinculada bloquea editar/borrar, no necesariamente revisar.
- Conteo físico: un alta por mes actual del servidor, comprobada por consulta previa; `countedAt` lo fija servidor. La DB tiene unicidad de timestamp, no de mes.
- `quantityUnit1` y `quantityUnit2` se guardan independientes; cálculo usa **quantityUnit2**, no convierte ni suma automáticamente quantityUnit1.
- Comparación = anterior base + recepciones convertidas − actual base. No resta merma/consumo ni añade producción del libro.
- Guardar conteo/recepción **no actualiza** `InventoryBalance` en sus handlers actuales.

## Recetas, producción y mermas

[recipe-control.ts](../src/lib/recipe-control.ts), [recipe-costing.ts](../src/lib/recipe-costing.ts), [production-control.ts](../src/lib/production-control.ts), [production-calculations.ts](../src/lib/production-calculations.ts).

- Receta nueva crea producto PT/SE junto a versión 1. Componentes positivos, distintos, activos, con stock; sin autorreferencia/ciclos en validación de recetas existentes.
- Una versión activa por receta (índice SQL parcial). Activar congela costes de componentes (6 decimales) y suma de coste unidad (4); actualiza coste/precios del producto resultado.
- Editar receta **sin producción** puede reemplazar componentes de la misma versión y activarla; con producción crea versión nueva y sustituye anterior. No afirmar inmutabilidad absoluta.
- Borrar receta con producción es lógico (`deletedAt`), conserva versiones y producto. Sin producción se borran receta/versiones, no producto.
- Consumo teórico = cantidad producida × cantidad por unidad; real por defecto teórico. Cualquier diferencia relevante requiere motivo; exceso sobre tolerancia → revisión si empleado, aprobación directa si gestor.
- El stock de productos con control se publica **también si queda `REVIEW_REQUIRED`**: aprobar cambia revisión, no hace una segunda salida. Sin movimientos elegibles puede existir producción sin InventoryTransaction.
- Sin receta exige excepción; no acepta consumos explícitos. Receta activa sin coste inicializado bloquea producción.
- Fuera de turno solo gestores y con motivo. En turno debe estar abierto, ser propio para empleado y carecer de revisión operativa.
- Merma exige producto activo con stock y motivo activo; motivo `OTRO` exige notas.
- Saldo se modifica con movimientos agregados a 4 decimales; salida con insuficiencia devuelve conflicto salvo `allowNegative` de gestor.
- Reversar crea transacción opuesta con `allowNegative:true` y marca registro, nunca borra el original; puede dejar saldo negativo. `reversalOfId` único impide duplicar reversa del movimiento.

## Facturas y gestoría

[invoices.ts](../src/lib/invoices.ts), [accounting-invoices.ts](../src/lib/accounting-invoices.ts), [accounting-reconciliation.ts](../src/lib/accounting-reconciliation.ts).

- Factura operativa: proveedor y emisor con NIF normalizado coincidente, receptor fiscal fijo en código (no se reproduce el identificador), número/fecha/domicilio y al menos una línea.
- Tipos línea PRODUCTO (ID obligatorio), PRODUCTO_GENERICO (sin ID) o CARGO. Importes no negativos; no nuevos importes pagados en facturas, históricos conservados.
- Cotejo de albaranes compara cantidades y precio neto medio por producto o descripción genérica; tolerancia 0.01; cargos excluidos. Alertas no equivalen a rechazo automático.
- Guardar crea DRAFT aunque `status` sea CONFIRMADA. Conformar exige ADMIN/PARTNER y AUTHORIZE, adjunto, periodo abierto, acreedor y distribución de `confirmedAmount + withheldAmount` no superior al total; Decimal y diferencia admitida hasta 0.009 por debajo. Retención positiva exige motivo. Resultado CONFIRMED o PARTIALLY_CONFIRMED. El detalle añade revisión/confirmación explícita, también con captura vinculada, sin editar totales ni registrar pagos; CAS por estado/updatedAt y 409 si cambia. Validador/fecha y auditoría transaccionales, sin reatribuir históricos anteriores.
- Captura contable admite proveedor/número opcionales; fecha real YYYY-MM-DD. Bases exenta/21/10/4/2 y otros tipos (0.01–100, 2 decimales). `totalBase`, `totalVat`, `invoiceTotal` se recalculan en servidor.
- Total captura = suma bases + suma cuotas − IRPF. En manual se calcula cuota; OCR puede preservar cuota leída. Original de captura no se guarda; sí texto OCR.
- Duplicado de captura: mismo NIF normalizado y referencia sin separadores, sin filtro de socio/entidad/año/importe. POST/PATCH devuelve 409 antes de escribir salvo confirmación explícita de todos los IDs coincidentes; edición excluye su propio ID. Comprobación/guardado serializados por identidad en transacción `ReadCommitted`. No es UNIQUE: permite excepción revisada y conserva alerta. Sin NIF/número no se puede cotejar. [Flujo](flows/accounting.md).
- Sugerencias nunca crean un vínculo; sin proveedor explícito **pueden actualizar** `supplierId`/estado SUGGESTED o NOT_APPLICABLE. Consultar con `supplierId` (alias `proveedorId`) no persiste elección/estado.
- Para revisar albaranes se resuelve proveedor explícito → NIF → guardado → nombre exacto normalizado único; el nombre no acredita identidad fiscal. Se consultan hasta 100 albaranes libres, salvo captura EXPENSE o ya vinculada. [Contrato](api/accounting.md).
- Vincular albaranes crea factura operativa nueva, no completa una existente; si ya existe combinación proveedor/serie/número, conflicto. Sumar productos de catálogo agrupa cantidades/base; genéricos permanecen como líneas; transporte opcional genera cargo sin cuota.
- Identidad de proveedor por NIF; falta/discrepancia exige motivo. Estado final DRAFT/ISSUE, nunca conformado/pagado por vincular.
- Vínculo a factura ya existente exige **número y NIF** coincidentes en servidor; el selector UI presenta coincidencia por cualquiera.
- ADMIN/PARTNER pueden desvincular con motivo, liberando albaranes y conservando factura/importes/pagos. Resolver incidencia limpia alertas y pasa a DRAFT salvo factura ya PAGADA, que pasa a CONFIRMED; registra auditoría.

## Gastos, pagos y control posterior

[payments.ts](../src/lib/payments.ts), [current-expenses.ts](../src/lib/current-expenses.ts), [API pagos](api/payments.md).

El seguimiento vive en `/admin/gastos` y `/socio/gastos`, no en Facturas. Alta de turno se mantiene en empleado. **Decisión del 01-01-2027:** anotar un gasto recoge una salida ya pagada; no requiere un segundo «Pagar». Se retiran pantalla/menú/capability Pagos y nuevas altas de Payment, no los servicios compartidos ni el histórico. Gastos sigue sin aprobación/rechazo, sin modificar los controles propios de facturas/anticipos.

- Gasto nuevo → REGISTERED, sin autorizar ni atribuir aprobador. En turno se fuerza COFFEE_SHOP + NO_RECEIPT, incluso si cliente enviara otra intención; sin turno exige REQUEST y concepto con más de una palabra.
- Categoría, acreedor y origen se validan; proveedores de mercancía no admiten gastos ni anticipos de este circuito. Compra menor `MEN` puede crear acreedor genérico; `OTR` ya no exige AUTHORIZE al crear/reclasificar.
- Estados editables definidos por `isEditableExpenseStatus`; no se permiten aplicaciones existentes. Edición efectiva deja REGISTERED, limpia aprobador/fecha/rechazo antiguos y audita antes/después, sin nueva autorización. Sin cambios no crea auditoría.
- Empleado solo edita gasto solicitado por él en turno propio abierto. Gestor puede corregir históricos sujeto a periodos. Borrado es VOID auditable, no eliminación física.
- Pendientes/autorizados históricos se tratan como registrados sin reescribirlos; REJECTED sigue histórico y no es pagable automáticamente. DRAFT/VOID/CLOSED tampoco se reactivan. Endpoint antiguo de autorización da 410 autenticado, sin escrituras. Anticipos conservan su aprobación/matriz.
- POST `/api/pagos` y `createPayment` rechazan **toda alta**, también EXPENSE/ADVANCE/INVOICE y mezclas, con 410 `PAYMENTS_MODULE_REMOVED`, sin DB/secuencia/ledger/auditoría ni validar cuerpo. HTTP conserva sesión y comprobación de origen.
- GET dashboard y documentos conservan claves vacías de gastos/facturas; no consultan CurrentExpense para ofrecer deudas pendientes. Histórico de Payment y sus permisos se conserva.
- Registrar gasto mantiene REGISTERED y el efecto actual en el fondo, **sin crear pagos ficticios ni convertir masivamente a PAID**. Las aplicaciones/estados/saldos históricos no se reescriben.
- Conciliador distinto del ejecutor; movimiento saliente con cuenta, entidad e importe exactos; ambas fechas en periodos abiertos. Conciliado/cerrado es inmutable para anulación.
- Anulación por otro autorizador crea compensación positiva y recalcula documentos, conserva aplicaciones históricas excluidas de sumas por estado VOID.
- Arqueo: custodio distinto de verificador, responsable de caja; diferencia = efectivo contado + justificantes − fondo fijo. Cero VALIDATED, resto ISSUE.
- Reposición: arqueo validado de misma caja, importe = justificado y un solo reembolso por arqueo; suma saldo. No demuestra una transferencia real ni descuenta otra cuenta.
- Cierre mensual bloquea si quedan salidas de extracto no conciliadas; guarda métricas. No hay pantalla para todos estos endpoints.
- Facturas conservan conformidad/documentos/Gestoría pero no registro de pagos: sin fecha/importe pagado en formulario/OCR, ni escritura de nuevos valores en POST/PATCH. Datos financieros previos no se reinician al editar; detalle histórico solo consulta. Se conserva consulta/anulación/conciliación autorizada de pagos antiguos y protección frente al borrado de facturas con pagos. P1c es `null` en indicadores/nuevos cierres; históricos sin reescritura. [Alcance](flows/payments.md#pagos-de-facturas-retirados).

## Perfil laboral

[Reglas](../src/lib/employee-profile.ts), [servicio](../src/lib/employee-profile-service.ts), [flujo y decisiones](flows/employee-profile.md).

- ADMIN/PARTNER registran la información laboral de Cafetería (EMPLOYEE) y Obrador (BAKERY); nóminas además respetan la política RRHH existente. EMPLOYEE/BAKERY y sus aliases solo consultan su perfil y PDFs propios, sin solicitudes ni escrituras ni gestión de compañeros.
- Fecha de entrada explícita; devengo anual = suma de `2,5 × días de alta del mes hasta corte / días reales del mes`, máximo 30 naturales. Incluye alta/corte, redondeo final a dos decimales; años bisiestos sin incremento de cupo.
- Compensación: 1 día libre por festivo realmente trabajado (`worked && holiday`), desde el alta y hasta hoy en el año consultado, fuera del tope ordinario de 30. Se suma al generado y a la previsión; los periodos registrados consumen el saldo conjunto. Recalcular desde fechas únicas evita duplicados; corregir la jornada revierte su aportación. Sin festivos futuros.
- Acumulación desde 2026: vacaciones y compensaciones pendientes de años anteriores se arrastran sin caducidad automática ni tope sobre el saldo acumulado. Se restan sus vacaciones activas, incluidas reservas, una sola vez; se conservan déficits. No se incorporan saldos anteriores a 2026. Recalcular desde el histórico, no incrementar contadores persistidos.
- Disfrutadas/reservadas se cuentan en naturales y se reparten por año; previsión anual y arrastre previsto de años futuros no equivalen a devengo actual. Sin baja o suspensiones automáticas; saldos negativos visibles.
- Jornada trabajada/festivo se registran manualmente y no se infieren del horario o de un Shift. Horario libre, no fichaje/horas acreditadas ni cálculo de pluses.
- Mutaciones bajo lock por empleado, versión requerida para corregir fecha/jornada existentes; no solapar vacaciones con otras activas o trabajo registrado. Anulación/retirada conserva auditoría.
- Nóminas PDF privadas hasta 6 MiB, propietario/gestor comprobado en cada descarga; no generan facturas ni pagos.
- Calendario semanal: ADMIN/PARTNER planifican por equipo Cafetería/Obrador con acceso activo (`authVersion >= 0`), misma franja 06:30–21:30; EMPLOYEE/BAKERY solo ven sus bloques publicados. Plantilla, bloques, cobertura, festivos y revisiones independientes; publicar un equipo nunca sustituye el otro. Servidor rechaza asignar o confirmar personal de otro equipo. Revocados excluidos de roster/bloques/vacaciones y del selector de Perfiles y nóminas, sin borrar historial; servidor rechaza asignarles o confirmarles turnos incluso con payload obsoleto. Publicar conserva bloques ocultos de inactivos. No es una fecha de baja laboral; consultar históricos por ID sigue sujeto a permiso gestor.
- Publicación atómica/versionada; borrador local no persistente, sin inferir asistencia de bloques o festivos previstos. Admite turnos partidos, no solapados por persona ni durante vacaciones/prealta. Alta no puede moverse después de bloques publicados.
- Mi horario del perfil es consulta del calendario publicado de esa persona, también para gestores; no mezcla tablas/formularios de jornadas. Asistencia y festivos quedan en su apartado. Selector `userId` de API autorizado por rol/propiedad y filtrado servidor; gestores pueden consultar el histórico individual de cuentas revocadas sin devolverlas al cuadrante activo.
- Festivo previsto y trabajado se confirman por separado: POST explícito del responsable sobre semana vigente, una vez por persona/fecha. No se duplica por tener varios bloques ni se revierte al mover/borrar el plan. Registrar vacaciones después de publicar señala conflicto al recargar, sin borrar horarios automáticamente.

## Encargos y cupones

[orders API](api/orders-coupons.md), [coupons.ts](../src/lib/coupons.ts), [coupon-validation.ts](../src/lib/coupon-validation.ts).

- Cualquier sesión puede crear y alternar pagado/entregado; solo ADMIN/PARTNER editar datos/borrar. Teléfono es string obligatorio, no validación telefónica.
- Entrega requiere destino OBRADOR/CAFETERIA. No hay importe ni líneas de venta en `Order`.
- Transición no entregado→entregado fija `deliveredAt` y crea/reprograma **un** cupón por encargo en transacción. Desmarcar entrega no borra cupón.
- Códigos nuevos de 4 caracteres alfanuméricos mayúsculos; consulta normaliza espacios/caso y puede aceptar códigos históricos más largos.
- Descuento de aplicación por defecto **10%**, máximo 100; esquema tiene default histórico 15. Alta actual siempre pasa valor configurado.
- Compartir activa `SENT`, `sentAt`, `expiresAt = sentAt + 15 días`; repetir no amplía vigencia. No exige Meta ni cron.
- Canje usa actualización condicional por no usado, SENT y no caducado. Prioridad de consulta: usado, pendiente, caducado, válido. No aplica automáticamente descuento a caja ni a una venta.

## Métricas que no son contabilidad completa

**Dashboard, decisión del 02-01-2027:** toda factura capturada en Gestoría es un gasto mensual **adicional** a Gastos corrientes (confirmado por el usuario). Suma ingresos declarados de turnos del mes, abiertos incluidos, y resta caja histórica (`cashExpense` + Expense), gastos corrientes por accrualDate con/sin turno (registrados, pendientes/autorizados históricos, pagados/cerrados; no borradores/rechazados/anulados) y todas las AccountingInvoice por date. Capturas sin vínculo o con factura operativa DRAFT también cuentan; no consulta/suma Invoice ni Payment para no duplicar la copia vinculada. Gestoría usa bases + todos los IVAs − IRPF, igual que su listado. Resultado, desglose, diario y CSV Gastos comparten importes en céntimos; días sin turno también se muestran. «Resultado del mes», no beneficio neto/fiscal ni saldo bancario; sin acreditar fecha de pago ni escribir fondos/estados. [Fórmulas/exportaciones](flows/exports.md#dashboard-operativo).

Venta teórica usa último conteo del mes y anterior, solo vendibles configurados: `max(0,(anterior + recibido − actual)/factorVenta) × PVPsinIVA`. Venta real usa `ShiftClose.netSales` de cerrados. No reconcilia automáticamente producción/mermas; las ventanas conteo-a-conteo y mes natural pueden diferir. Ver [exports](flows/exports.md) y [maintenance](maintenance.md).
