# InvoiceActions

Fuente: [`inventory/invoice-actions.tsx`](../../src/components/inventory/invoice-actions.tsx). Cliente de InvoicesPanel.

Props `canEdit`, `canDelete`, `canResolve`, `onView`, `onEdit`, `onDelete`, `onResolve`. Estado open/posición; menú fixed con listener mousedown exterior, sin portal ni listener Escape.

Acciones visibles según flags: detalle, editar, resolver, eliminar. `runAction` cierra y llama padre; no fetch/validación/confirmación de negocio propios. Menú por fila con botón identificado; no se verificó navegación completa de teclado/foco. API puede rechazar capacidad ofrecida por UI. [Panel](invoices-panel.md).
