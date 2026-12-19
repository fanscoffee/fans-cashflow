# SuppliersPanel

Fuente: [`inventory/suppliers-panel.tsx`](../../src/components/inventory/suppliers-panel.tsx). Cliente de InventoryPage, prop `canDelete=false`.

Estado lista/total/página/loading, vista/editor/saving/deleting, búsqueda/estado/categoría, error/éxito. Efecto GET proveedores con filtros/paginación.

Acciones: nueva/editar → SupplierForm → POST/PATCH, éxito refresca y cierra; cancelar vuelve sin escribir; eliminar confirma y DELETE, puede devolver dependencias; buscar/filtrar/paginar solo consulta. Permiso real de borrado también servidor.

Renderiza ratings y datos de proveedor; IBAN solo aparece si API lo permite. Mensajes de dependencia en `supplierDeleteError`; no borrar relaciones para forzar éxito. [Catálogo](../flows/catalog.md).
