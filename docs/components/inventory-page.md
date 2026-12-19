# InventoryPage

Fuente: [`inventory/inventory-page.tsx`](../../src/components/inventory/inventory-page.tsx). Cliente en inventario admin/socio. Prop `canDeleteProductsAndSuppliers=false`.

Estado: vista, productos/total/página/loading, mensajes/guardando/editor, producto para asociaciones, columnas aplicadas y borrador/modal, opciones proveedor, búsqueda debounced y filtros tipo/sección/estado/proveedor, revisión de lista. Efectos cargan productos con AbortController y proveedores.

| Control | Acción / persistencia |
|---|---|
| Vistas productos/proveedores/catálogos/recepciones/conteos/recetas/operaciones | Alterna panel; cada subcomponente es responsable de sus cargas |
| Buscar/filtrar/paginar | GET productos con query; aborta lectura anterior, reinicia página según filtro |
| Columnas, aplicar/cancelar | Borrador local; aplicar cambia tabla, cancelar no lo aplica; sin preferencia de usuario persistida observada |
| Nuevo / editar producto | ProductForm → POST/PATCH; éxito vuelve y refresca |
| Eliminar producto | ProductActions, confirmación → DELETE; permiso de prop y servidor, dependencias pueden impedir |
| Proveedores del producto | SupplierProductPanel, sin cambiar ruta |

Datos calculados de pricing solo lectura en tabla. Errores CRUD visibles; loading/vacío diferenciados. Botones y selects etiquetados; modal de columnas no implica accesibilidad completa verificada. [Catálogo](../flows/catalog.md).
