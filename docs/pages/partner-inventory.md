# `/socio/inventario`

Fuente: [`socio/inventario/page.tsx`](../../src/app/(dashboard)/socio/inventario/page.tsx). Cliente, sesión + [AppHeader](../components/app-header.md) + [InventoryPage](../components/inventory-page.md).

Calcula permiso de borrar productos/proveedores mediante `canDeleteInventoryItems`, no solo rol PARTNER. El literal nominal de excepción no se copia a documentación. Sin estado o carga de dominio adicional.

Todos los controles de inventario se documentan en el panel y sus formularios: filtros/columnas, CRUD, asociaciones, recepciones, conteos, recetas y operaciones. Endpoints revalidan permisos/dependencias. [Catálogo](../flows/catalog.md).
