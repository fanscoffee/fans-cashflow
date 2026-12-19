# ProductActions

Fuente: [`inventory/product-actions.tsx`](../../src/components/inventory/product-actions.tsx). Cliente en tabla productos. Props `onEdit`, `onSuppliers`, `onDelete`, `canDelete`.

Estado open/posición; refs y listener mousedown exterior; menú `fixed`, sin portal ni cierre Escape implementado. Botón abre; editar/proveedores/borrar cierran menú y llaman callback. `canDelete` oculta opción pero no autoriza servidor. Sin fetch ni persistencia propia; confirmación de borrado en padre.

Botón identificado y menú flotante; probar teclado/foco si se altera. [InventoryPage](inventory-page.md).
