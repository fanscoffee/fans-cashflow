# CatalogManager

Fuente: [`inventory/catalog-manager.tsx`](../../src/components/inventory/catalog-manager.tsx). Cliente sin props dentro de InventoryPage.

Estado tipo/lista/loading, alta/valor/descripción/prefijo, error/éxito. Efecto GET catálogos al cambiar tipo.

Acciones: seleccionar tipo; abrir/cancelar alta; POST con valor/descripcion y prefijo de familia; desactivar por DELETE; reactivar PATCH active true; borrar definitivo DELETE `?permanent=true` con confirmación. Éxito recarga, error conserva mensaje. Catálogo usado puede impedir borrado definitivo.

POST/PATCH para gestores; DELETE (desactivar o permanente) solo ADMIN, aunque UI ofrezca la acción a PARTNER. Prefijo normalizado/validado por servidor. No confundir desactivar con borrar fila. Controles nativos, required/disabled y confirmaciones; sin navegación a otra URL. [Catálogo](../flows/catalog.md).
