# `/socio/facturas`

Fuente: [`socio/facturas/page.tsx`](../../src/app/(dashboard)/socio/facturas/page.tsx). Cliente; [AppHeader](../components/app-header.md), [InvoicesPanel](../components/invoices-panel.md), [CurrentExpensesTracking](../components/current-expenses-tracking.md).

Listados/detalle/formularios viven en paneles. Permite crear, adjuntar/conformar según función, vincular captura, resolver incidencia/borrar según estado y gestionar gastos extra.

**Diferencia UI/API**: un detalle puede ofrecer editar a PARTNER, pero PATCH factura exige ADMIN y devuelve 403. No documentarlo como capacidad efectiva del socio. Guardado multi-petición puede quedar parcial; cancelar/reintentar no revierte lo guardado.

[Facturas](../flows/invoices.md) · [Gestoría](../flows/accounting.md) · [Pagos/gastos](../flows/payments.md).
