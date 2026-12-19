# `/admin/facturas`

Fuente: [`admin/facturas/page.tsx`](../../src/app/(dashboard)/admin/facturas/page.tsx). Cliente; [AppHeader](../components/app-header.md), [InvoicesPanel](../components/invoices-panel.md) y [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Sesión determina `canAccess` de gastos; sin carga de documentos propia. Paneles mantienen listas, detalle/alta/edición, errores y recargas independientes. Controles: buscar/paginar facturas, leer OCR, guardar/adjuntar/conformar, detalle/vincular/resolver/borrar y alta/edición/anulación de gasto extra.

Acceso efectivo ADMIN/PARTNER en APIs de lectura/alta; edición de factura **solo ADMIN**. Cancelación local no revierte peticiones ya completadas. [Facturas](../flows/invoices.md) · [Pagos/gastos](../flows/payments.md).
