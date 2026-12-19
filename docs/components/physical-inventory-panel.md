# PhysicalInventoryPanel

Fuente: [`inventory/physical-inventory-panel.tsx`](../../src/components/inventory/physical-inventory-panel.tsx). Cliente sin props en InventoryPage.

Estado listado/total/página, vista, productos/líneas/notas/búsqueda, ID editado, detalle/comparación/anterior y loading/saving/mensajes. GET inventarios y productos; detalle/comparación bajo demanda.

Acciones: nuevo/editar, filtrar productos localmente, introducir cantidades compra/base y notas, guardar POST/PATCH, cancelar; ver detalle/comparación; borrar con confirmación DELETE; paginar lista. Éxito refresca; errores mantienen contexto.

Lectura/alta/edición para gestores; DELETE solo ADMIN, aunque UI también pueda mostrarlo a PARTNER. Fecha de alta la fija servidor y solo permite un conteo en mes actual por comprobación. Dos cantidades no se convierten entre sí; comparación usa base. No crea ajuste de ledger. Campos numéricos/etiquetas y estados vacíos; detalle loading independiente. [Conteos](../flows/physical-counts.md).
