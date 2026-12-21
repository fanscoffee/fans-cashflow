# Guía para desarrollar módulos de negocio

## Antes de crear una carpeta

1. Identificar un proceso completo y valor reconocible, no un archivo grande.
2. Leer [catálogo](module-catalog.md), [reglas existentes](../business-rules.md) y pruebas del proceso.
3. Nombrar datos propios, lecturas externas y escrituras transaccionales.
4. Separar hechos actuales de objetivo. Un wrapper sobre Prisma global no basta para declarar extracción.

## Estructura mínima

```text
src/modules/<negocio>/
  index.ts          Única entrada pública
  contracts.ts      Entradas, salidas y puertos realmente necesarios
  service.ts        Casos de uso y reglas
  __tests__/        Contratos y invariantes
```

No es obligatorio crear más archivos ni una interfaz por clase. El piloto utiliza funciones. Una utilidad sin persistencia/IO no necesita un repositorio.

### Imports y exports

- Consumidores: `import { createCouponModule } from "@/modules/coupons"`.
- Prohibido: importar `@/modules/coupons/service` o `contracts`.
- Dentro del módulo: rutas relativas a su propia carpeta.
- Nunca importar `app`, componentes, `lib/prisma`, Auth.js, `process.env` o tipos del cliente generado desde el dominio portable.
- Un módulo dependiente consume únicamente la API pública del otro; si necesita una transacción conjunta se compone en el anfitrión, no se abre otra conexión dentro.
- Evitar que módulos de negocio importen el catálogo comercial concreto. Reciben una función de comprobación de capacidad; la integración determina de dónde viene el derecho.

ESLint y [pruebas de límites](../../src/application/__tests__/module-boundaries.test.ts) protegen Cupones. Extenderlas al migrar otro módulo. Compilar un consumidor sin aliases ni tipos de Next detecta dependencias no visibles en una prueba con todo el monolito cargado.

## Contrato de un módulo

Documentar propósito, versión inicial, APIs/exportaciones, configuración y compatibilidad real. Tipos públicos no deben filtrar `Prisma.TransactionClient`, Request/Response o Session. Los IDs de entidades externas y sus read models son contratos, no permiso para escribir sus tablas.

En Cupones, la comprobación de sesión queda en `withAuth`; compartir recibe un permiso de gestión calculado por servidor. `redeem` exige ID de actor. La cuenta comercial se resuelve en el anfitrión. Estos datos no se toman del JSON del navegador.

### Adaptadores

Crear un puerto cuando resuelve una dependencia concreta:

- Repositorio para consultas/escrituras que deben funcionar fuera de Prisma.
- Reloj para expiración reproducible.
- Generador para emisión determinista en pruebas.
- Configuración validada en lugar de leer entorno desde el negocio.

No crear `EmailProvider`, `BillingProvider`, event bus o repositorio CRUD genérico sin un caso real. Un proveedor de cobros SaaS debe actualizar concesiones fuera del negocio; no autorizar canjes directamente.

### Composición

El anfitrión mantiene las URLs, parsea Zod, autentica, traduce errores HTTP y proporciona el repositorio. Usa el mismo `tx` si ya existe una unidad transaccional. En Fans, emitir un cupón se integra en la transacción de entrega, sin job asíncrono nuevo.

Para navegación/componentes, la disponibilidad solo presenta opciones. El servicio y el handler deben comprobar capacidad antes de persistencia. Cambiar props o JavaScript del navegador no debe conceder acceso.

## Estados de disponibilidad

Antes de habilitar una baja comercial:

- Enumerar rutas, lecturas laterales, tareas, callbacks, badges y notificaciones.
- Denegar servidor, retirar navegación y no provocar errores colaterales en módulos que siguen activos.
- Definir qué ocurre con documentos y FKs cascade. No borrar al desactivar.
- Rechazar composiciones con dependencias ausentes.
- Definir reactivación y evitar backfill/reenvío/revaluación tácitos.

No marcar `migrated:true` en el catálogo hasta cumplir estos puntos y sus pruebas. Los módulos legacy no admiten todavía cambios comerciales independientes.

## Pruebas mínimas y definición de terminado

1. Contratos y reglas con reloj/repositorio controlados.
2. Permisos distintos de derechos contratados; 401/403 y ausencia de acceso a persistencia.
3. Formatos HTTP actuales, aliases y defaults conservados.
4. Adaptador con escrituras condicionales y unidad transaccional; SQL real aislado cuando la garantía lo requiera.
5. Baja, lecturas laterales, retención y reactivación.
6. Consumidor independiente por index y compilación sin infraestructura anfitriona.
7. Typecheck, lint y regresión.
8. Documentación, riesgo pendiente y rollback, sin afirmar verificación de servicios que no se ejecutó.

Consultar [plan](migration-plan.md) y [resultado del piloto](verification.md).
