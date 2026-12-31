# `/socio/facturas`

Fuente: [`socio/facturas/page.tsx`](../../src/app/(dashboard)/socio/facturas/page.tsx). Cliente; [AppHeader](../components/app-header.md) e [InvoicesPanel](../components/invoices-panel.md).

Listado/detalle/formulario viven en el panel. Permite crear, adjuntar/conformar según función, vincular captura, resolver incidencia/borrar según estado.

El seguimiento y registro de gastos extra se trasladan a [Gastos corrientes](partner-expenses.md). Facturas ya no carga el listado de gastos.

Sin registro de pagos de facturas ni campos de fecha/importe pagado; lista sin columna Pago, detalle conserva datos históricos solo consulta. Documentos/conformidad/adjuntos/vínculos se mantienen. [Retirada](../flows/payments.md#pagos-de-facturas-retirados).

SOCIO/PARTNER con AUTHORIZE puede usar **Validar factura** desde detalle, también con captura vinculada, sin necesitar el PATCH de edición reservado a ADMIN. Exige revisión/confirmación, adjunto (subida con REGISTER), versión actual y periodo abierto; no modifica importes ni crea pagos. [Flujo](../flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).

**Diferencia UI/API**: un detalle puede ofrecer editar a PARTNER, pero PATCH factura exige ADMIN y devuelve 403. No documentarlo como capacidad efectiva del socio. Guardado multi-petición puede quedar parcial; cancelar/reintentar no revierte lo guardado.

[Facturas](../flows/invoices.md) · [Gestoría](../flows/accounting.md) · [Pagos/gastos](../flows/payments.md).
