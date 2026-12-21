# Verificación del piloto y pendientes

## Alcance implementado

- Monolito modular, sin workspace ni dependencias nuevas.
- Catálogo tipado de diez módulos candidatos; resolución de derechos por cliente, independiente de roles y cobros.
- Restricción explícita: Fans solo admite desactivar Cupones; el anfitrión rechaza bajas de módulos todavía legacy.
- API pública de Cupones y diez operaciones de repositorio, sin imports anfitriones.
- Adaptador Prisma y composición; fachadas de compatibilidad para imports existentes.
- Emisión en la transacción de entrega; activación/canje condicionales conservados.
- Cuatro endpoints con sesión y capacidad en servidor; permisos anteriores mantenidos.
- Disponibilidad de pantalla, navegación móvil/escritorio, notificaciones, badges y lecturas laterales de encargos.
- Protección de cupones retenidos frente a cascade al borrar encargos con módulo desactivado.
- Consumidor independiente de memoria, compilación aislada y pruebas de límites/imports.

No cambian esquema, migraciones, lockfile, precios o cuentas de la aplicación. La concesión predeterminada conserva todas las funciones. No se ejecutó seed, migración, consulta de datos reales o integración de cobro.

## Comprobaciones

| Comprobación | Resultado |
|---|---|
| Regresión focal existente antes de añadir tests | 74 pruebas aprobadas en 13 archivos de cupones, encargos y UI |
| Pruebas nuevas de contrato/capacidades/límites/UI | 29 aprobadas en 6 archivos; una prueba de UI requirió corregir el orden de `act`, no el comportamiento de aplicación |
| `pnpm exec tsc --noEmit --incremental false` | Correcto |
| `pnpm lint` | Correcto |
| Compilación independiente | Correcta con `tsc -p fixtures/coupons-consumer/tsconfig.json --outDir <temporal>` |
| Consumidor compilado bajo Node | Emisión, activación y único canje comprobados sin entorno/base/Next |
| Regresión completa final | **1.109 pruebas aprobadas en 154 archivos; 0 fallos y 0 pendientes** |
| Enlaces relativos de documentación | Sin referencias locales rotas |
| `git diff --check` | Correcto |

Las pruebas usan URL PostgreSQL local no operativa y configuración Storage vaciada. Reporte de ejecución temporal fuera del repositorio; no se publican credenciales ni datos.

La regresión final ejecutó `pnpm exec vitest run --reporter=json --outputFile=<temporal>`. La compilación aislada y posterior ejecución Node devolvieron emisión/activación/canje único correctos. No fue necesario iniciar la aplicación o conectarse a una base.

Pruebas relevantes:

- [Resolver por cliente](../../src/core/capabilities/__tests__/capabilities.test.ts): concesiones distintas, subconjuntos, requisitos, IDs inválidos, ciclos e inmutabilidad.
- [Composición Fans](../../src/application/__tests__/customer-capabilities.test.ts): defaults compatibles y rechazo de bajas legacy.
- [Contrato público](../../src/modules/coupons/__tests__/coupons.test.ts): ciclo, privacidad, permisos, expiración, reemisión y conflictos.
- [Enforcement HTTP](../../src/application/__tests__/coupon-enforcement.test.ts): 401/403 antes de persistencia, subcapacidades, emisión opcional, lectura lateral y retención.
- [UI](../../src/application/__tests__/coupon-availability.test.tsx): accesos retirados y avisos de encargos conservados.
- [Límites](../../src/application/__tests__/module-boundaries.test.ts): imports runtime internos, API pública y consumidor sin anfitrión.

## No verificado / no implementado

- No build de producción, servidor Next, E2E móvil/hardware ni navegador real.
- No prueba transaccional contra PostgreSQL real: las garantías dependen de constraints y operaciones condicionales preservadas; memoria/mocks no las certifican.
- No prueba de RLS, Storage o despliegue remoto.
- No multitenancy ni filtrado de datos por organización. customerId de una concesión **no** es aislamiento.
- No panel de licencias, cambios contractuales en caliente, historial comercial o integración de proveedor de cobros.
- No extracción independiente de UI ni publicación de paquete.
- No modularización completa del resto de negocios; catálogo expresa objetivo y marca su estado.

La configuración comercial es versionada por instalación y requiere un despliegue consistente. No se introducen activaciones remotas en caliente ni periodos de gracia implícitos. Los errores y carreras legacy ajenos al piloto no se corrigen por refactorización.

## Decisiones de producto pendientes antes de comercializar

1. **Alojamiento:** una instalación/base por cliente inicialmente, o iniciativa multitenant separada con aislamiento probado.
2. **Planes:** combinaciones vendibles y si Cupones puede ofrecerse sin Encargos en otro anfitrión; hoy la integración Fans requiere ambos.
3. **Bajas:** bloqueo total o consulta histórica, gracia para canjear cupones compartidos, retención y soporte de regularización.
4. **Licencias y plazas:** pago único/suscripciones, medida de usuarios activos y política al exceder límites; no equiparar plazas con acceso individual comprado.
5. **Configuración por negocio:** identificación fiscal, ubicaciones, marca/mensajes y excepciones nominales deben revisarse antes de extraer otros módulos.
6. **Próximo piloto:** Encargos es el siguiente candidato de bajo riesgo; pagos/caja requieren una etapa posterior con pruebas SQL.

Ninguna de estas decisiones se activa en el contrato actual: los usuarios existentes mantienen todas sus capacidades. Esta entrega no hace commit/push automáticamente.

[Índice de la iniciativa](README.md) · [Plan de migración](migration-plan.md).
