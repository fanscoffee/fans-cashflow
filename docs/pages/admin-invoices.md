# `/admin/facturas`

Fuente: [`admin/facturas/page.tsx`](../../src/app/(dashboard)/admin/facturas/page.tsx). Cliente; [AppHeader](../components/app-header.md) e [InvoicesPanel](../components/invoices-panel.md).

Espera sesión; sin carga de documentos propia. El panel mantiene lista, detalle/alta/edición, errores y recargas. Controles: buscar/paginar facturas, leer OCR, guardar/adjuntar/conformar, detalle/vincular/resolver/borrar.

El seguimiento y alta/edición/anulación de gastos corrientes están ahora en [Gastos corrientes](admin-expenses.md), no al pie de Facturas. No se consultan gastos desde esta página.

Acceso efectivo ADMIN/PARTNER en APIs de lectura/alta; edición de factura **solo ADMIN**. Cancelación local no revierte peticiones ya completadas. [Facturas](../flows/invoices.md) · [Pagos/gastos](../flows/payments.md).
