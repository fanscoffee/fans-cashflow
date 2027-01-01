# Conversión progresiva en producto modular

Revisión inicial: **19-12-2026**, código base `bf29cfb91045ba95c67c6bd3357e9979256105fe`, árbol limpio. Esta iniciativa continúa la [documentación funcional](../README.md); distingue **observado**, **propuesto** e **implementado**.

| Entregable | Documento |
|---|---|
| Diagnóstico contrastado | [architecture-diagnosis.md](architecture-diagnosis.md) |
| Catálogo, propiedad de datos y contratos objetivo | [module-catalog.md](module-catalog.md) |
| Arquitectura y decisiones | [target-architecture.md](target-architecture.md) |
| Capacidades contratadas y composición comercial | [commercial-capabilities.md](commercial-capabilities.md) |
| Migración, criterios y reversión | [migration-plan.md](migration-plan.md) |
| Desarrollo de módulos | [developing-modules.md](developing-modules.md) |
| Extracción y consumidor del piloto | [extracting-coupons.md](extracting-coupons.md) |
| Verificaciones, riesgos y decisiones pendientes | [verification.md](verification.md) |
| Auditoría actualizada de base y uso de tablas (31-12-2026) | [Base y preparación como producto](../audits/database-and-product-2026-12-31.md) · [66 tablas y objetos gestionados](../audits/table-inventory-2026-12-31.md) |
| Siguientes incrementos de producto (31-12-2026) | [Hoja de ruta actualizada](product-roadmap-2026-12-31.md) |

El objetivo **no** es hacer toda la aplicación modular en una entrega. El piloto es el ciclo de **cupones**; el resto permanece en su ubicación y con su comportamiento. No se introduce cobro comercial ni aislamiento multitenant.

La auditoría posterior contrasta el estado real de `4bb15ca` y el catálogo remoto, incorpora Personal y los cambios financieros recientes y prioriza revisar permisos antes de comercializar. No ha extraído nuevos módulos ni aplicado cambios de tablas/permisos.
