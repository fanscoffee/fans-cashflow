# AccountingInvoiceActions

Fuente: [`accounting/accounting-invoice-actions.tsx`](../../src/components/accounting/accounting-invoice-actions.tsx). Cliente en lista contable.

Props `linked:boolean`, `reviewLabel`, `onReview`, `onEdit`, `onDelete`. Estado open/posición; menú fixed y cierre por mousedown exterior, sin portal ni listener Escape.

Revisar llama callback; editar/borrar no ofrecidos si linked. Cierra antes de ejecutar; no HTTP ni persistencia propia, confirmación de borrado en padre. Botón de acciones identificado; linked no sustituye bloqueo de servidor. [AccountingPanel](accounting-panel.md).
