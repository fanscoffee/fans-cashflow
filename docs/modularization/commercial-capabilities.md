# Derechos contratados y composición comercial

## Cuatro conceptos independientes

| Concepto | Fuente / pregunta |
|---|---|
| Autenticación | Auth.js: ¿quién ha iniciado sesión? |
| Autorización | Roles, propiedad y funciones: ¿puede este actor realizar esta acción? |
| Derechos contratados | Configuración de cliente: ¿está disponible este módulo/capacidad? |
| Feature flags | Despliegue/experimento: ¿se usa una implementación nueva? No otorgan licencia ni permisos |

Condición de servidor: sesión válida **y** capacidad contratada **y** permiso de operación **y** reglas de datos. Ningún administrador puede saltarse una baja contractual. No se introduce un sistema de flags porque no se necesita para el piloto.

## Base sencilla y tipada

Catálogo de IDs de [módulos](module-catalog.md) con requisitos obligatorios y capacidades. Resolver genérico recibe `{customerId, modules, capabilities?}`; si se omite `capabilities`, habilita las declaradas de los módulos concedidos. Una lista explícita permite subconjuntos, sin otorgar capacidades de módulos ausentes.

Se valida: IDs desconocidos, capacidades desconocidas, requisitos ausentes y ciclos. No se activan dependencias automáticamente. La configuración de Fans mantiene todos los módulos y capacidades actuales por defecto.

**Límite implementable seguro:** solo Cupones está migrado para bajas. La composición anfitriona rechaza configuraciones que pretendan desactivar módulos legacy; así no se promete un bloqueo que sus endpoints aún no implementan. Una configuración tipada no demuestra enforcement de todos los negocios.

## Cliente y operación

`src/application/customer-capabilities.ts` selecciona el cliente de esta instalación con configuración versionada de confianza. Puede representar diferentes contratos mediante la misma fuente de aplicación/configuración, **no un fork**. El resolver se prueba con clientes distintos; el runtime actual no admite dos organizaciones con datos compartidos.

Por ahora cambiar derechos requiere despliegue. Un futuro repositorio de licencias puede sustituir esa lectura, con revisión/auditoría, invalidación y proyección pública al cliente. No usar localStorage, parámetros HTTP o una variable enviada por el usuario como autoridad.

La UI usa una proyección sin secretos para presentación; los servicios del servidor resuelven otra vez. Si el cliente altera JavaScript, las operaciones siguen denegadas.

La configuración actual contiene únicamente el cliente de esta instalación y puede incluirse en el código cliente sin secretos. Si se introduce un directorio de contratos persistido, deberá ser exclusivo del servidor y enviar a la UI solo la proyección del cliente seleccionado; no importar ese directorio desde componentes cliente.

### Configurar una instalación sin cupones

En `customer-capabilities.ts`, la entrada de `customerGrants` del cliente seleccionado concede los módulos permitidos. Para ensayar una baja, excluir `coupons` de esa lista y mantener los demás. No basta con pasar otro customerId a una API: se ignora como autoridad.

Para una instalación con Cupones pero sin emisión de nuevos incentivos, mantener el módulo y declarar una lista explícita de capacidades que conserve todas las legacy y omita `coupons.issue`. Del mismo modo pueden omitirse `coupons.share` o `coupons.redeem`. La ausencia de `coupons.access` desactiva todas de forma efectiva.

Estas pruebas deben hacerse primero con datos de ensayo. No se cambió la concesión del cliente actual. El mismo código y catálogo sirven a instalaciones con configuración diferente; no es necesario mantener ramas de código por plan.

## Baja y reactivación de Cupones

- Módulo ausente o capacidad `coupons.access` denegada: no acceso `/cupones`, navegación ni pendientes/códigos en campana/encargos; endpoints 403 después de autenticar.
- Capacidades separadas para emitir, compartir y canjear permiten restringir funciones. `access` es prerrequisito efectivo de las demás en el adaptador.
- Entrega de encargo sigue funcionando sin emitir si no hay derecho de emisión. No se hace rollback de entrega por no contratar el incentivo.
- No borrar, anular, reactivar ni extender cupones existentes automáticamente. Caducidad sigue su reloj. Al reactivar no se hace backfill.
- Se bloquea eliminar un encargo que borraría un cupón retenido mientras el módulo está desactivado; la FK cascade no es una política de retención comercial.
- Dependencia: Cupones requiere Encargos en Fans. El resolver rechaza el contrato inválido; no elimina datos para «resolverlo».

No se implementa consulta read-only de históricos sin licencia, expiración de periodos de gracia ni excepción para cupones ya compartidos: requieren decisión de producto.

## Separación de cobro

`CustomerGrant` representa capacidades, no un recibo, saldo o identificador de Stripe/otro proveedor. No tiene callbacks de cobro ni importa `payments.ts`. Tesorería operativa de la cafetería tampoco es el cobro del SaaS.

| Modelo comercial futuro | Qué produciría la política comercial, fuera del negocio |
|---|---|
| Licencia de pago único | Concesión persistente de módulos/capacidades |
| Suscripción por cliente | Concesión vigente del cliente |
| Por usuario | Concesión de organización y límite de plazas, no módulos comprados por cada usuario |
| Por módulos | Conjunto de módulos y requisitos validados |
| Combinado | Concesión resultante de licencia, periodo, módulos y límites |

Plazas, fechas comerciales, facturas SaaS, webhooks y proveedor de pago **no están implementados**. Primero decidir reglas; después un adaptador comercial traduce su estado a una concesión, con auditoría y política de errores. Una caída del proveedor no debe invocar directamente reglas de canje o borrar datos.
