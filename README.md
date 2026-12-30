# Fans CashFlow

Aplicación interna para gestionar la caja y la actividad de una cafetería y un obrador: turnos, ingresos, gastos, fondo, productos, proveedores, recepciones, inventarios, recetas, producción, mermas, facturas, pagos, encargos y cupones.

Esta guía explica **qué permite hacer la aplicación, dónde encontrar cada función y cómo empezar a trabajar con el proyecto**. Los permisos, cálculos y detalles de implementación se desarrollan en la [documentación completa](docs/README.md).

> **Tres diferencias importantes:** registrar un pago no envía una transferencia bancaria; guardar una recepción o un conteo no actualiza automáticamente el libro de existencias; y una captura de gestoría no es una factura operativa autorizada para pagar.

## Contenido

- [Por dónde empezar](#por-dónde-empezar)
- [Perfiles y permisos](#perfiles-y-permisos)
- [Funciones de la aplicación](#funciones-de-la-aplicación)
- [Guía de trabajo habitual](#guía-de-trabajo-habitual)
- [Mapa de pantallas](#mapa-de-pantallas)
- [Conceptos y límites importantes](#conceptos-y-límites-importantes)
- [Tecnologías y estructura](#tecnologías-y-estructura)
- [Puesta en marcha local](#puesta-en-marcha-local)
- [Configuración](#configuración)
- [Pruebas y mantenimiento](#pruebas-y-mantenimiento)
- [Despliegue](#despliegue)
- [Documentación de referencia](#documentación-de-referencia)

## Por dónde empezar

| Si necesitas… | Empieza aquí |
|---|---|
| Conocer las posibilidades de la aplicación | [Funciones](#funciones-de-la-aplicación) y [pantallas](#mapa-de-pantallas) |
| Registrar mercancía, facturas o capturas contables | [Manual de recepciones y facturas](docs/manual-usuario-recepciones-facturas.md) |
| Entender un proceso de principio a fin | [Flujos de trabajo](docs/flows/README.md) |
| Instalar o mantener el proyecto | [Desarrollo](docs/development.md) y [configuración](docs/configuration.md) |
| Preparar un cambio de código o dar contexto a un LLM | [Contexto del proyecto](docs/PROJECT_CONTEXT.md), [guía para LLM](docs/LLM_GUIDE.md) y [arquitectura](docs/architecture.md) |
| Consultar reglas, permisos o limitaciones | [Reglas de negocio](docs/business-rules.md) y [hallazgos de mantenimiento](docs/maintenance.md) |

## Perfiles y permisos

| Perfil | Funciones principales |
|---|---|
| **Administrador** (`ADMIN`) | Administración de usuarios y acceso a los módulos de gestión, sujeto a las restricciones de cada operación |
| **Socio** (`PARTNER`, identificado como `SOCIO` en valores históricos) | Resumen de actividad, fondo, historial, efectivo, inventario, facturas, gestoría y pagos según permisos |
| **Empleado** (`EMPLOYEE` / `EMPLEADO`) | Turno, gastos asociados, recepciones, encargos/cupones y consulta de su propio perfil laboral |
| **Obrador** (`BAKERY` / `OBRADOR`) | Acceso a encargos y verificación de cupones; no habilita por sí mismo los módulos de turnos o producción |

**El perfil no concede todas las acciones de un módulo.** Los pagos también dependen de funciones asignadas, entidad, vigencia y separación de responsabilidades. Algunas eliminaciones y la edición de facturas operativas están reservadas al administrador; la reapertura de turnos corresponde al socio.

Las entidades **Obrador** y **Cafetería** clasifican documentos y cuentas: no deben confundirse con los perfiles de usuario.

Detalle: [reglas de acceso](docs/business-rules.md) · [autenticación y usuarios](docs/flows/access.md) · [permisos de la API](docs/api/README.md).

## Funciones de la aplicación

### 1. Acceso y administración de usuarios

- Inicio de sesión con correo y contraseña.
- Acceso con **llaves de acceso o passkeys** mediante WebAuthn en `/login`; pueden utilizar biometría o los mecanismos disponibles en el dispositivo.
- Registro, consulta y eliminación de las passkeys propias desde las pantallas de empleado y socio.
- Navegación adaptada al perfil y cierre de sesión desde la cabecera.
- Cierre automático tras **2 minutos de inactividad**, para empleados en `/empleado` y `/empleado/perfil`.
- Administración de cuentas: alta de usuarios, cambio de contraseña, revocación y reactivación de acceso en los casos permitidos, conservando el historial de actividad.

La entrada `/` ofrece contraseña; la alternativa con passkey está en `/login`. Su disponibilidad depende del navegador y del dispositivo; en producción debe configurarse un origen HTTPS correcto.

[Guía del proceso](docs/flows/access.md) · [Pantalla de usuarios](docs/pages/admin.md).

### 2. Turnos e ingresos

- Apertura de turno de **mañana o tarde**, con cálculo automático del fondo inicial.
- Registro y corrección de ingresos en efectivo, Caixa y Santander según permisos y estado del turno.
- Consulta del turno abierto propio y del último cerrado para el empleado.
- Cierre con lectura local de la imagen del ticket mediante **OCR**, es decir, reconocimiento de texto.
- Revisión manual de fechas, número de cierre, ventas, devoluciones, descuentos, medios de cobro e impuestos.
- Justificación de diferencias entre el ticket y los importes declarados.
- Confirmación de revisión de producción y mermas antes del cierre.
- Alternativa de cierre **sin información del ticket**.
- Reapertura del último turno por un socio, sujeta a las comprobaciones del servidor.
- Historial con filtros por fechas, franja, estado y persona.

Solo puede existir **un turno abierto en toda la aplicación**. Reabrirlo no elimina su revisión operativa ni habilita nuevas operaciones ordinarias de producción o merma.

[Turnos y fondo](docs/flows/shifts-fund.md) · [Pantalla de empleado](docs/pages/employee.md) · [Historial](docs/pages/shift-history.md).

### 3. Fondo y destino del efectivo

- Aportaciones al fondo con importe, descripción y usuario responsable.
- Consulta del fondo calculado y del historial de aportaciones.
- Búsqueda y filtros de fechas; carga del historial en bloques de diez registros.
- Clasificación del efectivo de cada turno: **depósito, ingreso en fondo, guardado o FANS**.
- Consulta mensual y exportación CSV del seguimiento de efectivo.

El fondo de turno se calcula a partir de apertura, aportaciones y gastos; **no suma automáticamente las ventas**. Elegir un destino del efectivo es una clasificación: no ejecuta un depósito ni crea una aportación.

[Gestión del fondo](docs/pages/fund.md) · [Seguimiento de efectivo](docs/pages/cash.md) · [Fórmulas](docs/business-rules.md).

### 4. Productos, proveedores y catálogos

- Alta, consulta, edición y eliminación condicionada de productos.
- Generación de códigos por tipo y familia y avisos de posibles duplicados.
- Clasificación por tipo de artículo, familia, sección y estado.
- Unidades de compra, almacenamiento y venta, con factores de conversión.
- Configuración de peso, lotes, conservación, alérgenos y límites de existencias.
- Costes e IVA de compra y venta, precio fijo o por margen, beneficio unitario y desviación frente al margen objetivo.
- Listado con búsqueda, filtros, paginación y selección de columnas.
- Gestión de proveedores: identificación fiscal, contacto, condiciones comerciales y valoraciones.
- Asociación de varios proveedores a un producto, con referencia, precio, plazo, pedido mínimo y proveedor principal.
- Gestión de catálogos auxiliares: altas, reactivación, desactivación y borrado según permisos y uso.

El margen se calcula sobre el precio de venta sin IVA, no como un recargo sobre el coste. Los borrados pueden estar bloqueados por permisos o por relaciones e historial existentes.

[Catálogo y proveedores](docs/flows/catalog.md) · [Panel de inventario](docs/components/inventory-page.md).

### 5. Recepciones de mercancía y albaranes

- Registro manual o asistido por OCR desde foto o PDF.
- Selección de proveedor, código de albarán y fecha de recepción.
- Líneas de catálogo o **productos genéricos**, sin crear una ficha de producto.
- Cantidades recibidas, precios sin IVA, envases, lotes, caducidades y transporte.
- Resumen de bases, cuotas de IVA y total.
- Búsqueda por código, filtros por proveedor, fechas y revisión, y listado paginado.
- Consulta de detalle y marca de revisión con usuario y fecha.
- Edición o eliminación de albaranes libres, según permisos; bloqueo cuando están vinculados a una factura.

El empleado dispone de una pantalla específica de registro. El archivo utilizado para OCR no se conserva y **guardar el albarán no publica movimientos de existencias**.

[Manual de usuario](docs/manual-usuario-recepciones-facturas.md) · [Flujo de recepción](docs/flows/receipts.md).

### 6. Inventarios físicos y comparación de ventas

- Registro de conteos físicos, con comprobación de un alta por mes.
- Introducción de cantidades en unidad de compra y unidad base, con notas.
- Búsqueda de productos, consulta de conteos, edición y eliminación según permisos.
- Comparación entre conteo anterior, recepciones del periodo y conteo actual.
- Estimación de ventas teóricas de productos vendibles y comparación con las ventas netas de los tickets de cierre.
- Avisos cuando faltan conteos, configuración de productos o tickets.

Las dos cantidades del conteo se guardan por separado; la comparación usa la cantidad en unidad base. Este cálculo **no integra automáticamente producción y mermas**, ni convierte el conteo en un ajuste del libro de existencias.

[Conteos físicos](docs/flows/physical-counts.md) · [Métricas y cálculos](docs/flows/exports.md).

### 7. Recetas, producción, mermas y existencias

- Creación y edición de recetas con producto resultado, ingredientes, cantidades y tolerancia de consumo.
- Gestión de versiones y conservación del historial cuando ya existen producciones.
- Cálculo de costes de receta y conservación de los costes de sus componentes al activar una versión.
- Registro de producción con consumos teóricos y reales.
- Justificación de desviaciones o de producción sin receta.
- Revisión y aprobación de producciones que superan la tolerancia.
- Registro de mermas por producto, cantidad, motivo y observaciones.
- Publicación de entradas y salidas para los productos con control de existencias.
- Operaciones administrativas fuera de turno y ajustes a una cantidad objetivo, con motivo.
- Reversión de producciones y mermas mediante movimientos opuestos, conservando los originales.

La producción pendiente de revisión **ya puede haber actualizado existencias**: aprobarla no repite los movimientos. Las operaciones de empleado requieren su turno abierto y sin revisión operativa cerrada.

La API también dispone de acciones de activación, desactivación e inicialización de costes de versiones que no tienen un control dedicado en todas las pantallas.

[Proceso de producción](docs/flows/production.md) · [API de recetas y existencias](docs/api/production.md).

### 8. Facturas operativas y gastos corrientes

**Facturas operativas:**

- Registro manual o asistido por OCR de datos fiscales, líneas, cargos, descuentos e impuestos.
- Selección y cotejo de albaranes, con alertas de diferencias.
- Gestión por entidad y tipo de documento.
- Consulta de estados, importes pendientes, incidencias y vínculos con gestoría.
- Adjuntos privados PDF, JPG o PNG, de hasta 6 MiB.
- Conformidad total o parcial para el circuito de pagos, con importe retenido y motivo cuando corresponda.
- Resolución de incidencias y eliminación condicionada por vínculos, pagos y permisos.

**Gastos corrientes:**

- Pantalla propia en **Gestión → Gastos corrientes**, separada de Facturas.
- Registro desde el turno abierto o como gasto extra sin turno.
- Clasificación por entidad, categoría, acreedor y tipo de justificante según el caso.
- Seguimiento con filtros, búsqueda y paginación.
- Registro y edición **sin autorización previa**, también para gastos extra y de turno; estado «Registrado».
- Anulación con historial y registro del pago aparte en Pagos. Los antiguos pendientes de autorizar no requieren aprobación; los rechazos históricos no se reactivan automáticamente.

Guardar una factura, subir su archivo y conformarla son operaciones separadas: un fallo posterior puede dejarla guardada. Los gastos corrientes no admiten adjuntos; el alta del antiguo circuito de gastos de turno está retirada.

La migración `20261230000000_register_current_expenses_without_authorization` añade el estado sin reescribir gastos históricos; **aplicada y verificada con autorización el 30-12-2026** en la base configurada. Otros entornos deben aplicarla antes de desplegar.

[Facturas operativas](docs/flows/invoices.md) · [Gastos y pagos](docs/flows/payments.md).

### 9. Gestoría y vinculación documental

- Captura manual o por OCR local de facturas de mercancía, gastos y servicios.
- Registro de bases exentas, IVA del 21 %, 10 %, 4 %, 2 % y otros tipos, IRPF y forma de pago.
- Recálculo de totales y conservación del texto reconocido, no del archivo original.
- Aviso **antes de guardar** si otra captura tiene el mismo NIF y número, con fecha, importe y quién la registró. Para continuar exige revisión explícita; también comprueba al editar y coordina altas simultáneas.
- Sugerencias de proveedores y albaranes para revisión humana.
- Creación de una **nueva factura operativa** al confirmar la vinculación de una captura con albaranes.
- Vinculación de una captura a una factura operativa ya existente, exigiendo coincidencia de NIF y número.
- Desvinculación por administrador o socio con motivo, conservando la factura operativa.
- Consulta de tickets de cierre y exportaciones para gestoría.

Vincular no conforma ni paga. Las sugerencias no crean vínculos automáticamente, aunque consultarlas puede guardar el proveedor o el estado sugerido.

[Gestoría y conciliación documental](docs/flows/accounting.md) · [Manual operativo](docs/manual-usuario-recepciones-facturas.md).

### 10. Pagos y control financiero

**Desde las pantallas de pagos:**

- Consulta por entidad de documentos y saldos del circuito.
- Gastos corrientes registrados disponibles para pagar con acreedor e importe pendiente, sin autorización/rechazo.
- Registro de pagos contra un documento, indicando fecha, importe, medio y cuenta de origen.
- Control de importe pendiente, cuentas, medios y periodos; conformidad/autorización y segregación de facturas/anticipos se conservan, no se exigen para gastos corrientes.

**Capacidades adicionales de la API, sin una pantalla completa para cada una:**

- Pagos con aplicaciones a varios documentos compatibles.
- Solicitud y autorización de anticipos.
- Administración de acreedores, cuentas, medios de pago y categorías.
- Asignación de funciones y reglas de autorización por entidad e importe.
- Cambio de datos bancarios limitados a sus últimos cuatro dígitos, con segunda autorización.
- Anulación de pagos permitidos con movimientos de compensación.
- Importación de extractos mediante movimientos estructurados y conciliación con pagos.
- Arqueos y reposiciones de caja chica.
- Indicadores y cierre mensual, con bloqueo de periodos según estado.
- Registro de movimientos de fondos y eventos de auditoría.

**Los pagos se registran internamente: la aplicación no ordena transferencias ni se conecta a un banco para ejecutarlas.**

[Flujo de pagos](docs/flows/payments.md) · [Contratos de la API](docs/api/payments.md).

### 11. Encargos, cupones y notificaciones

- Alta de encargos con cliente, teléfono, fecha y hora de entrega, destino —Obrador o Cafetería— y comentario.
- Búsqueda, filtros, ordenación y presentación en tarjetas o tabla según el dispositivo.
- Marcado de pagado y entregado; edición de datos y borrado reservados a socios y administradores.
- Consulta por periodo y exportación CSV según la interfaz y el perfil.
- Avisos de encargos próximos de hoy y mañana.
- Generación de un cupón único al marcar un encargo como entregado.
- Códigos nuevos de cuatro caracteres alfanuméricos; descuento configurable, del **10 % por defecto**.
- Gestión de cupones pendientes por socios y administradores.
- Compartición mediante WhatsApp, la hoja de compartir del dispositivo o copia del mensaje con confirmación manual.
- Activación durante **15 días desde que se comparte**, sin prolongar la vigencia al repetir la acción.
- Verificación y canje de un solo uso, con control de solicitudes simultáneas.
- Avisos de cupones pendientes sin revelar sus códigos a perfiles sin permiso de gestión.

Compartir no demuestra que el destinatario haya recibido el mensaje. No se utiliza la API de Meta ni un envío automático programado. Marcar un encargo como pagado no crea un pago contable; canjear un cupón tampoco aplica automáticamente el descuento a una venta.

[Encargos y cupones](docs/flows/orders-coupons.md) · [Guía de WhatsApp](GUIA_META_WHATSAPP.md).

### 12. Resúmenes y exportaciones

- Panel mensual con número de turnos, ingresos, gastos y diferencia entre ambos.
- Gráficos diarios de ingresos y gastos y comparaciones entre mañana y tarde.
- Resumen de gastos por proveedor.
- Comparación de venta teórica y venta declarada en tickets.
- CSV de turnos, gastos, efectivo, encargos y tickets desde sus respectivas vistas.
- Excel del circuito operativo de facturas y gastos.
- Excel de capturas de gestoría sin vínculo, por rango de creación.
- Identificación de facturas vinculadas para no duplicarlas como capturas en las exportaciones.

Los archivos dependen de filtros, fechas y estados: una captura vinculada a una factura todavía en borrador o incidencia puede quedar fuera de ambas exportaciones contables. El resumen de caja **no representa por sí solo el resultado contable completo** del negocio.

[Métricas y exportaciones](docs/flows/exports.md).

## Guía de trabajo habitual

### Perfil del empleado y equipo

- **Perfil** (`/empleado/perfil`): nóminas PDF privadas, horarios, días trabajados/festivos y vacaciones; cada empleado solo consulta lo suyo.
- **Mi horario** muestra únicamente el calendario publicado de la persona del perfil, también al consultarlo desde Equipo; los registros/formularios de asistencia quedan en **Días trabajados y festivos**.
- **Gestión → Equipo** (`/admin/equipo`, `/socio/equipo`): administradores y socios registran la fecha de entrada y gestionan esa información.
- El desplegable de **Perfiles y nóminas** solo incluye empleados con acceso activo; las cuentas revocadas quedan ocultas, sin borrar perfiles ni nóminas históricas.
- **Calendario semanal**: empleados con acceso activo por día/hora en franja **06:30–21:30**, bloques movibles y redimensionables estirando sus bordes sin formulario, con turnos partidos. Las cuentas revocadas no aparecen, sin borrar su historial. «Guardar y publicar semana» hace visible a cada empleado únicamente su horario. Incluye cobertura y vacaciones; no acredita asistencia automáticamente.
- Vacaciones: **2,5 días naturales por mes de alta**, prorrateo diario de meses incompletos y máximo 30 nuevos días al año. Desde **2026**, vacaciones y descanso por festivos pendientes se acumulan para los años siguientes, sin caducidad automática ni saldos anteriores a 2026. Desglose de acumuladas, devengadas, disfrutadas, programadas y previsión; depende del histórico registrado.
- No deduce asistencia de turnos de caja ni calcula salarios. No hay solicitudes del empleado.
- Cada festivo realmente trabajado suma **1 día libre adicional** al saldo; marcar solo festivo no suma. El responsable puede confirmarlo con un botón, sin duplicar días al repetir.

**Estado de activación:** migración aplicada y bucket `employee-documents` creado/verificado como privado en el proyecto configurado; clave servidor disponible en el entorno local revisado (29-12-2026). No se abrieron ni subieron nóminas para probarlo. Otros entornos deben configurar sus propios secretos. [Cómo publicar nóminas](docs/flows/employee-profile.md#empezar-a-publicar-nóminas).

El nuevo calendario usa `20261229000000_add_employee_weekly_schedules`, aplicada/verificada con autorización en la base configurada el 29-12-2026; **despliegue de código pendiente**. Otros entornos deben aplicar la migración antes de desplegar. Los horarios históricos como texto se conservan, no se importan automáticamente a bloques. [Funcionamiento y límites](docs/flows/employee-profile.md#calendario-semanal-publicado).

### Jornada de un empleado

1. Entrar y abrir el turno, comprobando el fondo inicial.
2. Registrar los ingresos, gastos de turno y operaciones de producción o merma que correspondan.
3. Registrar las entregas recibidas desde **Recepciones**, revisando el albarán.
4. Consultar encargos próximos y actualizar sus estados.
5. Revisar producción y mermas, leer el ticket de cierre, corregir sus datos y cerrar el turno.

### Revisión de un socio o administrador

1. Consultar el resumen, historial de turnos, fondo y destino del efectivo.
2. Mantener productos, proveedores, recetas y asociaciones.
3. Revisar recepciones y conteos físicos.
4. Registrar o revisar facturas y capturas de gestoría; confirmar los vínculos pertinentes.
5. Conformar documentos y tramitar gastos/pagos respetando las funciones y la separación de responsables.
6. Revisar cupones pendientes y exportar la información del periodo.

Para instrucciones concretas y errores posibles, consulta los [11 flujos documentados](docs/flows/README.md).

## Mapa de pantallas

| Ruta | Para qué sirve | Guía |
|---|---|---|
| `/` | Acceso con contraseña | [Inicio](docs/pages/home.md) |
| `/login` | Acceso con contraseña o passkey | [Acceso](docs/pages/login.md) |
| `/admin` | Administración de usuarios | [Usuarios](docs/pages/admin.md) |
| `/admin/inventario` | Gestión de inventario desde administración | [Inventario](docs/pages/admin-inventory.md) |
| `/admin/facturas` | Facturas operativas | [Facturas](docs/pages/admin-invoices.md) |
| `/admin/gastos` | Seguimiento y registro de gastos corrientes | [Gastos](docs/pages/admin-expenses.md) |
| `/admin/pagos` | Gestión de pagos | [Pagos](docs/pages/admin-payments.md) |
| `/admin/equipo` | Gestión laboral del equipo | [Equipo](docs/pages/admin-team.md) |
| `/empleado` | Apertura, trabajo y cierre del turno | [Turnos](docs/pages/employee.md) |
| `/empleado/recepciones` | Registro de entregas | [Recepciones](docs/pages/employee-receipts.md) |
| `/empleado/perfil` | Consulta del perfil laboral propio | [Perfil](docs/pages/employee-profile.md) |
| `/socio` | Resumen de actividad | [Panel del socio](docs/pages/partner.md) |
| `/socio/fondo` | Fondo y aportaciones | [Fondo](docs/pages/fund.md) |
| `/socio/historial-turnos` | Consulta del historial | [Historial](docs/pages/shift-history.md) |
| `/socio/efectivo` | Clasificación del efectivo | [Efectivo](docs/pages/cash.md) |
| `/socio/inventario` | Productos, proveedores y operaciones de inventario | [Inventario](docs/pages/partner-inventory.md) |
| `/socio/facturas` | Facturas operativas | [Facturas](docs/pages/partner-invoices.md) |
| `/socio/gastos` | Seguimiento y registro de gastos corrientes | [Gastos](docs/pages/partner-expenses.md) |
| `/socio/pagos` | Gestión de pagos | [Pagos](docs/pages/partner-payments.md) |
| `/socio/equipo` | Gestión laboral del equipo | [Equipo](docs/pages/partner-team.md) |
| `/gestoria` | Capturas y vinculación documental | [Gestoría](docs/pages/accounting.md) |
| `/gestoria/tickets` | Tickets de cierre y CSV | [Tickets](docs/pages/tickets.md) |
| `/encargos` | Encargos y seguimiento de entrega | [Encargos](docs/pages/orders.md) |
| `/cupones` | Verificación, canje y pendientes según perfil | [Cupones](docs/pages/coupons.md) |

El acceso efectivo depende de la sesión, el perfil y las comprobaciones de cada operación. Productos, proveedores, recetas y conteos son vistas dentro de inventario, no rutas adicionales.

## Conceptos y límites importantes

| Concepto | Qué significa |
|---|---|
| **Fondo de turno** | Saldo heredado y ajustado por aportaciones y gastos; no equivale a una cuenta de pagos |
| **Recepción** | Registro documental de mercancía recibida; no es una entrada automática en el libro de existencias |
| **Conteo físico** | Foto de las cantidades declaradas; no es un ajuste automático del libro |
| **Factura operativa** | Documento con líneas, impuestos, conformidad y posibilidad de recibir aplicaciones de pago |
| **Captura de gestoría** | Datos fiscales independientes; solo tiene relación con una factura operativa si se confirma el vínculo |
| **Vincular** | Relacionar documentos; no autoriza ni paga la factura |
| **Conformar** | Validar el importe de una factura para el circuito de pagos |
| **Pago registrado** | Apunte interno aplicado a documentos; no ejecución bancaria |
| **OCR** | Ayuda para extraer datos que siempre deben revisarse |

Consulta el [glosario](docs/glossary.md), las [reglas de negocio](docs/business-rules.md) y las [limitaciones conocidas](docs/maintenance.md) antes de interpretar métricas o cambiar un proceso.

## Tecnologías y estructura

### Evolución hacia producto modular

La [iniciativa de modularización](docs/modularization/README.md) define módulos de negocio, dependencias y derechos contratados separados de los permisos y del cobro. El piloto de **cupones** dispone de API pública y un [consumidor independiente](fixtures/coupons-consumer/README.md).

La configuración predeterminada conserva todas las funciones. Por ahora solo cupones admite desactivación completa; los demás módulos siguen en migración. Esto **no añade multitenancy ni integra un proveedor de cobros**. Consulta el [diseño comercial](docs/modularization/commercial-capabilities.md) y las [verificaciones](docs/modularization/verification.md).

| Área | Tecnología |
|---|---|
| Aplicación | Next.js 16.3.4, React 19.2.4 y TypeScript |
| Acceso y sesiones | Auth.js / NextAuth v5; WebAuthn propio con SimpleWebAuthn |
| Base de datos | PostgreSQL, Prisma 7 y adaptador `pg` |
| Archivos privados | Supabase Storage |
| Interfaz y gráficos | Tailwind CSS 4 y Recharts |
| Formularios y validación | React Hook Form y Zod |
| Lectura documental | Tesseract.js y PDF.js, con procesamiento local |
| Exportaciones | CSV y Excel con `write-excel-file` |
| Pruebas | Vitest, Testing Library y jsdom |

```text
src/app/          Pantallas, layouts y rutas de la API
src/components/   Componentes y formularios de interfaz
src/hooks/        Lógica compartida de encargos, filtros e inactividad
src/lib/          Reglas de negocio, persistencia, OCR y exportaciones
src/types/        Contratos compartidos
prisma/           Esquema, migraciones y datos iniciales
scripts/          Informes, preparación de datos y reparaciones específicas
public/           Recursos estáticos y archivos necesarios para OCR
docs/             Guías funcionales y técnicas
```

Inventario funcional actualizado: **24 páginas, 72 componentes fuera de páginas y layouts, 12 flujos, 98 archivos de rutas API y 62 modelos de datos**.

[Arquitectura](docs/architecture.md) · [Componentes](docs/components/README.md) · [Modelo de datos](docs/data-model.md) · [Integraciones](docs/integrations.md).

## Puesta en marcha local

### Requisitos

- Node.js y pnpm en las versiones fijadas en [mise.toml](mise.toml): Node **22.13.1** y pnpm **10.34.9**.
- Una base PostgreSQL de desarrollo y configuración de acceso propia.
- Supabase Storage configurado si se van a utilizar adjuntos de factura.

### Pasos

1. Revisa las [instrucciones del repositorio](AGENTS.md) y la [guía de desarrollo](docs/development.md).
2. Prepara las variables locales según [configuración](docs/configuration.md). No compartas ni subas secretos al repositorio.
3. Instala las dependencias con el archivo de bloqueo:

   ```sh
   pnpm install --frozen-lockfile
   ```

   La instalación genera el cliente Prisma mediante `postinstall`.

4. Prepara el esquema y el acceso inicial **en una base aislada**, revisando las migraciones y los datos iniciales antes de ejecutarlos. Los scripts de demostración, migración de datos históricos y reparación no son pasos automáticos de instalación.
5. Inicia el servidor:

   ```sh
   pnpm dev
   ```

6. Abre [http://localhost:3000](http://localhost:3000). La aplicación no tiene registro público de usuarios.

### Comandos habituales

| Comando | Finalidad |
|---|---|
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` | Genera el cliente Prisma y compila para producción |
| `pnpm start` | Arranca una compilación existente |
| `pnpm lint` | Analiza el código con ESLint |
| `pnpm test` | Ejecuta pruebas en modo de seguimiento |
| `pnpm test:run` | Ejecuta las pruebas una vez |
| `pnpm test:coverage` | Genera el informe de cobertura |

**Precaución con los datos:** `db:seed`, `db:migrate-payments-legacy` y `db:seed-payments-demo` realizan escrituras. Los informes `db:report-accounting-history` y `db:check-accounting-reconciliation` consultan la base configurada y pueden mostrar datos sensibles. Su alcance está en el [inventario de scripts](docs/development.md).

## Configuración

| Variable | Finalidad |
|---|---|
| `DATABASE_URL` | Conexión PostgreSQL de la aplicación |
| `DIRECT_URL` | Conexión prioritaria para la CLI Prisma y determinados scripts |
| `AUTH_SECRET` | Secreto principal de Auth.js |
| `NEXTAUTH_SECRET` | Alternativa de compatibilidad para el secreto |
| `NEXTAUTH_URL` | Origen de la aplicación utilizado para validar WebAuthn |
| `NEXT_PUBLIC_SUPABASE_URL` | Dirección del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública de los clientes auxiliares Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Credencial exclusiva del servidor para archivos privados; nunca exponerla al navegador |
| `COUPON_DISCOUNT_PERCENTAGE` | Porcentaje de descuento de los cupones |
| `NODE_ENV` | Entorno de ejecución, normalmente gestionado por las herramientas |

En producción, el secreto de autenticación debe tener al menos 32 caracteres y el origen WebAuthn debe coincidir con la dirección de acceso. **No se debe eliminar `NEXTAUTH_URL` suponiendo que `trustHost` la sustituye.**

Los adjuntos utilizan el depósito privado `payment-documents`. La lectura OCR necesita que sus recursos locales se desplieguen correctamente. Autenticación principal y sesiones pertenecen a Auth.js, no a Supabase Auth.

[Configuración detallada](docs/configuration.md) · [Integraciones y almacenamiento](docs/integrations.md).

## Pruebas y mantenimiento

La última ejecución registrada, del **30 de diciembre de 2026**, pasó **1.391 pruebas en 164 archivos**, TypeScript, ESLint, validación Prisma y **build de producción**, con servicios reales aislados, tras quitar la autorización de gastos corrientes. Incluye las mejoras laborales previas. Migración del enum aplicada/verificada separadamente por petición expresa; no equivale a navegador/E2E ni despliegue. El [histórico](docs/testing.md) conserva evidencia y límites.

Para desarrollar:

1. Localiza la [pantalla](docs/pages/README.md), el [componente](docs/components/README.md) y el [flujo](docs/flows/README.md).
2. Comprueba los permisos y las validaciones del servidor, no solo los botones visibles.
3. Conserva las transacciones, el historial y los controles de autorización afectados.
4. Ejecuta las pruebas pertinentes en un entorno seguro y actualiza la documentación.

**Notas de compatibilidad conservadas:**

- Antes de modificar convenciones o API de Next.js, consulta las guías de la versión instalada indicadas en `AGENTS.md`.
- El parche de `node-fetch` conserva la implementación nativa de URL de Node y evita una dependencia obsoleta; no lo retires sin revisión.
- Las sustituciones de dependencias de Auth.js evitan sus dependencias opcionales antiguas de WebAuthn; las rutas propias utilizan SimpleWebAuthn directamente.
- Se mantiene ESLint 9 por compatibilidad con los complementos actuales.
- Detén `pnpm dev` antes de reinstalar o actualizar dependencias. Si quedan referencias a rutas antiguas de pnpm, consulta la caché de desarrollo de Next; no borres datos ni compilaciones de producción para resolverlo.

[Pruebas y límites de verificación](docs/testing.md) · [Mantenimiento y hallazgos](docs/maintenance.md).

## Despliegue

El proyecto puede ejecutarse en una plataforma compatible con Next.js, como Vercel:

1. Configura PostgreSQL, las variables del servidor y el origen HTTPS.
2. Comprueba la configuración privada de Storage si se utilizarán adjuntos.
3. Aplica las migraciones revisadas al destino correcto, con copia de seguridad y un procedimiento de despliegue controlado.
4. Compila y despliega la aplicación junto con los recursos locales de OCR.
5. Verifica acceso, permisos, WebAuthn, lecturas de documentos y adjuntos en el entorno de destino.

No ejecutes datos de demostración ni reparaciones históricas como parte del despliegue habitual. Las políticas y permisos efectivos de los servicios remotos requieren verificación específica; no quedan garantizados por disponer de las variables.

[Guía técnica de desarrollo](docs/development.md) · [Configuración](docs/configuration.md) · [Límites de la revisión](docs/maintenance.md).

## Documentación de referencia

| Documento | Contenido |
|---|---|
| [Índice completo](docs/README.md) | Punto de entrada a toda la documentación |
| [Contexto del proyecto](docs/PROJECT_CONTEXT.md) | Resumen técnico para nuevas personas o LLM |
| [Guía para LLM](docs/LLM_GUIDE.md) | Decisiones, mapa de archivos/pruebas y continuidad segura |
| [Arquitectura](docs/architecture.md) | Organización, responsabilidades y recorrido de datos |
| [Reglas de negocio](docs/business-rules.md) | Permisos, cálculos, estados y validaciones |
| [Modelo de datos](docs/data-model.md) | Modelos, relaciones, precisiones y restricciones |
| [Integraciones](docs/integrations.md) | Autenticación, almacenamiento, OCR y compartición |
| [Configuración](docs/configuration.md) | Variables, dependencias y políticas |
| [Desarrollo](docs/development.md) | Preparación, comandos y scripts con precauciones |
| [Pruebas](docs/testing.md) | Herramientas, resultados y aspectos no verificados |
| [Glosario](docs/glossary.md) | Vocabulario funcional y técnico |
| [Mantenimiento](docs/maintenance.md) | Revisión de referencia, hallazgos y actualización |
| [Pantallas](docs/pages/README.md) | Ficha de cada una de las 24 páginas |
| [Componentes](docs/components/README.md) | Responsabilidades, propiedades e interacciones |
| [Flujos](docs/flows/README.md) | Procesos completos hasta sus efectos y persistencia |
| [API](docs/api/README.md) | Operaciones HTTP, permisos y contratos |
| [Manual de recepciones y facturas](docs/manual-usuario-recepciones-facturas.md) | Guía operativa para usuarios |

La descripción corresponde al código analizado; los límites e inconsistencias conocidos se mantienen en [mantenimiento](docs/maintenance.md). Ante una diferencia, contrasta la documentación con la implementación vigente.
