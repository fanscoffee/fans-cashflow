# ProductCombobox

Fuente: [`inventory/product-combobox.tsx`](../../src/components/inventory/product-combobox.tsx). Cliente usado en selección de productos.

Props `id?`, `ariaLabel?`, `products:ProductComboboxOption[]`, `selectedProduct?`, `value:string`, `onSelect(productId)`, `error=false`, `disabled=false`, `placeholder="Buscar producto..."`.

Estado open/search; normaliza texto de búsqueda, filtra opciones; efecto/listener cierra exterior. Abrir/escribir/seleccionar/teclado cambian búsqueda o llaman onSelect; no hace HTTP ni crea productos. `selectedProduct` permite conservar presentación de selección fuera de opciones actuales.

Roles/aria de combobox; `handleKeyDown` solo gestiona Escape en búsqueda, no navegación de flechas/selección activa. Deshabilitado impide interacción. Error es presentación del padre, no validación de producto válida. [ReceiptForm](receipt-form.md).
