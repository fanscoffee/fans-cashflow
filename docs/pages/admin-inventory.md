# `/admin/inventario`

Fuente: [`admin/inventario/page.tsx`](../../src/app/(dashboard)/admin/inventario/page.tsx). Cliente; consulta sesión para calcular `canDeleteInventoryItems`. Sin estado de dominio propio.

Compone [AppHeader](../components/app-header.md) + [InventoryPage](../components/inventory-page.md), pasando permiso de borrado. El panel gestiona productos, columnas, filtros, proveedores/asociaciones, catálogos, recepciones, conteos, recetas y operaciones fuera de turno. Cada control, petición y estado está en esa ficha y las enlazadas.

ADMIN puede borrar sujeto a dependencias; PARTNER que llegue por proxy no recibe automáticamente ese permiso. Servidor vuelve a validarlo. [Catálogo](../flows/catalog.md) · [Recepciones](../flows/receipts.md) · [Producción](../flows/production.md).
