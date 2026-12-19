# ShiftTicketsPanel

Fuente: [`accounting/shift-tickets-panel.tsx`](../../src/components/accounting/shift-tickets-panel.tsx). Cliente sin props en tickets de gestoría.

Estado periodo mensual/tickets/loading/error; carga GET gestoria/tickets al cambiar periodo. Acción exportar genera CSV local con fechas/importes/totales; no vuelve a OCR ni modifica cierre.

ADMIN/PARTNER. Lista vacía y error diferenciados. Selector de mes y botón exportar con estado de carga; datos de cierre declarados no implican integración TPV. [Exportaciones](../flows/exports.md).
