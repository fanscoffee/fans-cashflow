# Arquitectura objetivo y decisiones

## ADR-001: monolito modular primero

**Decisión:** conservar Next, una instalación y Prisma compartido; introducir límites de negocio en `src/modules`, composición en `src/application` y un núcleo pequeño en `src/core`. No workspace, microservicios, registro de paquetes ni contenedor de inyección.

**Motivo:** tamaño real de una aplicación, transacciones cruzadas existentes, una base y ausencia de consumidores externos actuales. Un workspace hoy añadiría configuración sin demostrar independencia. La compilación/consumidor aislados del piloto son la puerta de entrada a un paquete futuro, no una publicación anticipada.

```text
src/core/capabilities/       Resolución genérica de módulos/capacidades por cliente
src/modules/coupons/         Negocio, contratos e index público sin framework/ORM
src/application/            Catálogo, configuración y composición Fans
src/application/adapters/   Prisma y traducción a contratos del piloto
src/app/                    URLs, autenticación, validación HTTP y respuestas Next
src/components/             UI existente; negocio visual no se vuelve núcleo
src/lib/coupon-*.ts         Fachadas temporales de compatibilidad
```

## ADR-002: puertos concretos, no repositorio universal

El piloto necesita operaciones reales de persistencia (lectura, pendientes, activación/canje condicional, emisión/reprogramación). Un contrato `CouponRepository` las expresa. Prisma y sus includes se quedan en adaptador. El contrato de escritura condicional exige devolver si se modificó exactamente un registro; no sustituirlo por read-then-write en memoria en producción.

Se inyectan reloj, generador de código y descuento para eliminar acceso a entorno/Node del dominio. No se abstrae correo porque no existe, ni se crea un bus de eventos para una llamada de entrega dentro de una transacción.

## ADR-003: contratos públicos y propiedad

Fuera de un módulo solo se importa `src/modules/<nombre>/index.ts`; dentro, imports relativos. El dominio no importa app, `lib`, tipos de Prisma, Next o React. Datos de encargo requeridos por Cupones son un **read model** explícito, no una importación del modelo Order.

Cada módulo posee sus escrituras. Durante transición, los cruces legacy se registran como deuda; no se declara independencia del esquema de Fans ni de la FK Order-Coupon por haber aislado reglas. Un adaptador para otro proyecto debe proporcionar el origen de entrega y el repositorio.

## ADR-004: preservar superficie externa

Mismas URLs, JSON, permisos de roles, constantes, expiración y canje condicional con configuración predeterminada. Fachadas conservan imports de helpers usados por tests y rutas. No aprovechar para corregir carreras o cambiar reglas fiscales. Nuevos rechazos solo aparecen al desactivar explícitamente capacidades.

## ADR-005: UI no constituye un límite de negocio

AppHeader y notificaciones consultan la disponibilidad para ocultar accesos; servidor vuelve a comprobar capacidades. No se crea un sistema de componentes genérico alrededor de formularios distintos. Las pantallas del piloto siguen siendo adaptadores React de un servicio independiente.

## ADR-006: cliente de instalación, no multitenancy implícita

El anfitrión selecciona un cliente desde configuración de confianza; nunca desde query/body, rol o ID de usuario. Resolver capacidades por customerId no filtra datos por cliente. Una sola instalación/base pertenece a un cliente en este piloto.

## Dependencias y versiones

Núcleo y Cupones: TypeScript, sin dependencias runtime añadidas. Anfitrión: versiones actuales del lockfile. No instalación de dependencias ni cambio de ORM. Imports internos se verifican por pruebas de arquitectura y reglas ESLint; compilación independiente comprueba que no hacen falta aliases Next ni cliente Prisma.

Extraer a workspace solo cuando aparezca un segundo consumidor mantenido, con versionado de contrato, artefactos de build, política de migraciones y matriz de compatibilidad. Ver [guía del piloto](extracting-coupons.md).
