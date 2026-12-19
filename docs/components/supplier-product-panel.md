# SupplierProductPanel

Fuente: [`inventory/supplier-product-panel.tsx`](../../src/components/inventory/supplier-product-panel.tsx). Cliente. Props `productId`, `productCode`, `onClose`.

Estado relaciones/proveedores/loading/mensajes, asignación visible/proveedor/referencia/coste/plazo/mínimo/principal y búsquedas asignados/disponibles. Carga GET relaciones y proveedores activos.

Acciones: buscar local; abrir/cancelar asignación; POST relación con campos numéricos opcionales; PATCH principal; DELETE con `relationId` y confirmación; cerrar vuelve al producto. Éxito recarga/reset; error visible. Marcar principal coordina otras relaciones en servidor.

No cambia automáticamente el coste maestro del producto por mostrar un precio de proveedor. Mutaciones solo gestores; callback no garantiza que tabla padre ya tenga datos nuevos. [Catálogo](../flows/catalog.md).
