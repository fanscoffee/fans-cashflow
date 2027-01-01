# Hoja de ruta de producto y módulos — revisión 31-12-2026

**Propuesta basada en auditoría de `4bb15ca`**, no implementación de nuevos módulos. Continúa el [plan original](migration-plan.md), lo actualiza con Personal, personas compartidas, rectificaciones del fondo y retirada de nuevos pagos de facturas. [Auditoría de base/código](../audits/database-and-product-2026-12-31.md).

## Decisión de arquitectura

Mantener **monolito modular** sobre Next.js, Auth.js, Prisma y Supabase actuales. Una instalación/base por cliente sigue siendo la estrategia aprobada. No introducir microservicios, Redis, multitenancy, licencias/cobros SaaS o un segundo proyecto de pago como parte de esta revisión.

Separar tres trabajos diferentes:

1. **Componentes UI:** formularios, tablas y estados reutilizables cuando de verdad comparten contrato. Reducen duplicación, no definen por sí solos un producto.
2. **Módulos técnicos de negocio:** casos de uso, propiedad de datos, API pública y adaptadores. Este es el trabajo prioritario de extracción.
3. **Capacidades comerciales:** un módulo se puede vender/desactivar solo cuando navegación, lecturas laterales, escrituras, permisos, dependencias e históricos soporten su ausencia. Actualmente **solo Cupones** cumple ese perímetro.

No usar eliminación de tablas como mecanismo de desactivación comercial. No renombrar tablas para que coincidan con carpetas.

## Punto de partida real

- `src/modules/coupons/{contracts,service,index}.ts`: dominio y API pública portables.
- `src/application/coupons.ts` y `adapters/coupon-prisma-repository.ts`: composición con transacción/capacidad, persistencia del anfitrión.
- `src/application/module-catalog.ts`: diez módulos declarados; solo Cupones con `migrated: true`.
- `customer-capabilities.ts`: una instalación predeterminada; impide desactivar módulos legacy. No es multitenancy.
- ESLint y pruebas de arquitectura protegen Cupones, **no todos los dominios**.
- 76/100 handlers contienen operaciones directas Prisma/SQL; hay reglas en rutas, servicios y formularios. `payments.ts` concentra 824 líneas y varias responsabilidades. No basta con mover carpetas.
- Personal no está todavía en el catálogo, aunque tiene servicios, componentes y seis tablas propios.

## Propiedad propuesta: las 66 tablas sin huérfanas

No cambia las FKs ni la base existente; sirve para diseñar quién escribe y qué contratos leen los demás.

| Grupo / ID objetivo | Tablas propias | Frontera propuesta |
|---|---:|---|
| Núcleo técnico `core` | 5 | User, Passkey, WebAuthnChallenge, AuthenticationRateLimit, AuditEvent; identidad, seguridad y auditoría, no paquete comercial |
| Caja `cash-operations` | 7 | Shift, ShiftClose, Expense legacy, FundAddition, FundAdditionCorrection, CashTracking, ShiftOperationalReview |
| Personal `workforce` — candidato nuevo | 6 | EmployeeProfile/Day/Vacation/Payslip/ScheduleWeek/ScheduleBlock; consulta propia y gestión laboral |
| Encargos `orders` | 1 | Order; agenda y entrega, sin importar implementación de Cupones |
| Cupones `coupons` | 1 | Coupon; piloto existente |
| Catálogo `catalog` | 4 | Product, Supplier, SupplierProduct, Catalog |
| Recepciones `receipts` | 2 | Receipt, ReceiptLine |
| Conteos `physical-inventory` | 2 | PhysicalInventory, PhysicalInventoryLine |
| Producción `production` | 11 | Recetas/versiones/componentes, ubicación/saldos/transacciones/movimientos, producción/consumos, mermas/motivos |
| Facturas `invoices` | 4 | Invoice, InvoiceLine, InvoiceTax y PaymentAttachment: adjunto documental aunque conserve nombre/ruta antiguos |
| Gestoría `accounting` | 1 | AccountingInvoice y contratos de vinculación, no autoridad sobre escrituras internas de Facturas/Recepciones |
| Tesorería `payments` | 22 | Gastos/anticipos, acreedores, cuentas/medios, permisos/reglas, pagos/aplicaciones, conciliación, arqueos/reposiciones/cierres; reservas/compatibilidad conservadas |
| **Total** | **66** | [Lista exacta y evidencia por tabla](../audits/table-inventory-2026-12-31.md) |

Gastos permanece en sus páginas propias y como subdominio técnico de esta frontera financiera. No se convierte en otro módulo comercial por esta clasificación. Auditoría se comparte mediante un puerto, sin permitir escritura libre de tablas ajenas.

Hay **71 FKs cruzadas** en este reparto: 49 hacia identidad/auditoría y 22 entre negocios. Las primeras son en gran medida autoría/permisos esperados; las otras requieren contratos y coordinación transaccional. No todas deben desaparecer ni ser reemplazadas por eventos.

## Estructura objetivo incremental

```text
src/modules/<dominio>/
  contracts.ts         Entradas, salidas, errores y puertos propios
  service.ts           Casos de uso sin Next, Prisma, sesión global o process.env
  index.ts             Única entrada pública del dominio
  __tests__/           Contratos y reglas con adaptadores sintéticos

src/application/
  <dominio>.ts         Composición de la instalación
  adapters/            Prisma, Storage y traducción de modelos/DTOs
  workflows/           Puentes entre módulos y unidad de trabajo

src/app/               Mismas URLs, withAuth, traducción HTTP/JSON
src/components/        UI existente, agrupada progresivamente por dominio
src/core/              Capacidades y contratos técnicos pequeños
src/lib/               Fachadas de compatibilidad mientras se migra
```

No crear `BaseRepository<T>`, un contenedor de inyección o un bus asíncrono para todo. Los puertos deben expresar operaciones necesarias: canje condicional, versión, bloqueo, cálculo y persistencia atómicos. Los DTOs públicos no son tipos Prisma renombrados.

## Entregas propuestas y criterios

### 0 · Cerrar la superficie de base de datos

**Antes de comercializar.** Resolver A-01 de la auditoría con autorización separada, inventario de consumidores y ensayo SQL aislado. Conservar Auth.js, conexión servidor y contraseñas; no imponer MFA o activar RRHH restringido incidentalmente.

**Hecho cuando:** exposición/grants/RLS revisados, roles cliente denegados donde corresponde, servidor sigue operando y existe evidencia de reversión. No confundir catálogo correcto con una prueba de todos los flujos HTTP.

### 1 · Congelar contratos y propiedad, no comportamiento

Usar este inventario como registro inicial. Para cada módulo: propietario de escritura, consumidores, puntos de entrada, dependencias, permiso/capacidad, reglas transaccionales y política de consulta de históricos.

Actualizar la documentación y contratos de pruebas, no todas las rutas de golpe. Personal se añadirá al catálogo en una entrega propia, inicialmente **no desactivable** hasta completar su perímetro. No cambiar `migrated` para declarar terminado lo que solo se movió de carpeta.

**Hecho cuando:** las 66 tablas tienen propietario, los cruces tienen dueño/orquestador y cada cambio conserva URL/JSON/permisos.

### 2 · Siguiente incremento concreto: Encargos

Alcance pequeño y verificable, **sin migración SQL**:

1. Contratos y casos de uso de lista/alta/edición/entrega/borrado en `src/modules/orders`.
2. Repositorio explícito y composición; `src/app/api/encargos/**` conserva HTTP, validación y permisos actuales.
3. La proyección de cupón la aporta el anfitrión; Encargos no importa internos de Cupones.
4. Entrega + emisión/reprogramación permanecen en la misma transacción; no pasar a eventos asíncronos.
5. Conservar permisos de cambios de datos y toggles, respuesta actual y bloqueo del borrado con cupón retenido cuando Cupones está desactivado.
6. La UI existente puede seguir usando sus imports/fachadas; ordenar componentes es posterior al contrato.

**Hecho cuando:** pruebas de contrato y HTTP, entrega concurrente/idempotencia revisada, Cupones activado/desactivado probado, imports públicos verificados y consumidor aislado sencillo. No habilitar baja comercial de Encargos hasta cerrar dependencias con Cupones, navegación y datos.

### 3 · Personal, planificación y documentos laborales

Ya hay servicios cohesivos: `employee-profile-service.ts` y `employee-schedule-service.ts`. Separar reglas puras de repositorio, locks, auditoría y Storage; mantener la misma cuenta/perfil.

Preservar:

- Propiedad/privacidad SQL, empleados solo consulta y ADMIN/PARTNER gestionan.
- Pertenencias distintas del rol; ambos calendarios y revisión/publicación independientes.
- Locks de semana/persona, comprobación cruzada de solapes y festivo idempotente.
- Alta real, acumulación de vacaciones y saldo único; no asistencia por caja.
- PDFs privados, política RRHH actual y auditoría obligatoria de descarga. Ese GET escribe auditoría y no debe transformarse en lectura «inocua».

**Hecho cuando:** módulo laboral comprobable sin UI/Next, adaptador mantiene transacciones y permisos, regresiones de privacidad/calendarios/PDFs y pruebas de faltas de infraestructura. Baja comercial/históricos, si se quiere vender aparte, se decide después.

### 4 · Catálogo y Recepciones

Separar producto/precio/código/proveedor y lectura pública de catálogo. Recepciones consume snapshots por contrato; Facturas/Gestoría gestionan sus vínculos mediante el anfitrión.

Configurar progresivamente particularidades de la instalación: marca, identidad fiscal, ubicaciones, unidades, destinos y excepciones de permisos. No inventar un motor genérico de reglas ni cambiar valores reales en la extracción.

**Hecho cuando:** códigos/precios/revisión/duplicados y líneas genéricas conservan contrato; no aparecen movimientos de stock nuevos al registrar un albarán.

### 5 · Conteos y Producción

Extraer conteos físicos sin confundirlos con saldo de stock. Producción mantiene versiones, snapshots de costes, tolerancias, revisión de turno y movimientos/reversas.

**Hecho cuando:** lectores de catálogo y contexto de turno son explícitos; tests transaccionales en PostgreSQL aislado demuestran que no se duplica publicación ni reversa y que se conserva el control de saldo. No activar nuevas exigencias reglamentarias o cálculos salariales.

### 6 · Fronteras de Caja y finanzas, después

No son CRUD independientes. Extraer por subcasos de uso conservando unidad de trabajo:

- Caja/Fondo: abrir/cerrar/reabrir, aportaciones y rectificaciones, recalcular y propagar gastos. Mantener namespaces/orden de locks y consumo único de rectificaciones.
- Gastos: alta/edición/anulación **sin autorización previa**; interfaz separada de Facturas.
- Anticipos: conservar autorización y segregación vigentes.
- Pagos: ejecutar/anular, movimientos/saldos, conciliación y periodos.
- Facturas: documento/conformidad/adjuntos, **sin restaurar pagos nuevos de facturas**.
- Gestoría: captura/exportación y puentes documentales. No retirar sus transacciones ni escrituras auxiliares existentes sin decisión explícita.

`payments.ts` puede dividirse técnicamente en gastos, anticipos, ejecución, conciliación y periodos, pero no se publicarán de golpe cinco módulos comerciales. `RecurringContract`, `PaymentApproval` y `AuthorizationParameter` se resuelven como decisiones de producto/compatibilidad, no como basura a borrar durante un movimiento de archivos.

**Hecho cuando:** contratos financieros, rollback ante fallo y concurrencia SQL aislada pasan; históricos conservados, sin cambios de fondos o permisos reales para «probar».

### 7 · Producto instalable

Crear un procedimiento reproducible de instalación/configuración por cliente, sobre la infraestructura existente:

- Configuración confiable de marca, fiscalidad, franjas/ubicaciones y capacidades; nunca `customerId` del navegador como autorización.
- Migraciones versionadas e inmutables, comprobaciones de esquema/RLS/grants/buckets y versión de aplicación.
- Onboarding, backups/restauración ensayada, exportación, retención y soporte/observabilidad sin datos sensibles.
- Matriz de compatibilidad por módulo y modos de consulta de históricos al desactivar.
- Paquetes o workspace solo con un segundo consumidor mantenido y contrato versionado; microservicios/multitenancy/billing requieren decisión y proyecto propios.

No se ejecuta instalación de un segundo cliente ni se contrata infraestructura en esta auditoría.

## Regla de aceptación por cada PR

- Una frontera o caso de uso acotado, no «mover todo lib».
- URLs, JSON, roles y comportamiento predeterminado conservados.
- Lecturas/escrituras entre módulos solo por API pública o workflow documentado.
- Adapter Prisma transaccional conserva constraints, locks, CAS/idempotencia y auditoría.
- Tests de dominio/HTTP/adaptador/arquitectura; PostgreSQL real aislado cuando la garantía sea transaccional.
- Migración solo si hay necesidad de datos real, con autorización y reversión; no por reorganizar carpetas.
- Desactivación comercial no se declara antes de probar ausencia de efectos laterales e históricos.
- Documentación y evidencia actualizadas, sin usar datos de producción como fixtures.

## Qué se ha hecho en esta entrega

Auditoría de catálogo y código, clasificación completa de tablas y esta hoja de ruta. **No se han creado `orders`/`workforce` como módulos, modificado capacidades, movido lógica o borrado tablas.** La primera decisión recomendada es corregir la superficie de permisos; la primera extracción de negocio propuesta es Encargos.
