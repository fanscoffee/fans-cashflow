# `/gestoria`

Fuente: [`gestoria/page.tsx`](../../src/app/(dashboard)/gestoria/page.tsx). Cliente sin estado propio; cabecera + [AccountingPanel](../components/accounting-panel.md).

ADMIN/PARTNER. El panel implementa lista/paginación/búsqueda/fecha, captura OCR/manual, editar/borrar, revisar sugerencias, vincular/desvincular y exportación por rango.

Al revisar/vincular albaranes muestra [detalles de la factura capturada](../components/accounting-capture-details.md): fechas, concepto, entidad/tipo/origen, forma de pago documental y desglose de IVA/IRPF/totales guardados. Solo consulta, sin completar/editar importes ni registrar pagos; selección y confirmación de vínculo mantienen su funcionamiento.

Pantalla no es un rol «GESTORIA» ni convierte automáticamente una captura en factura pagable. Abrir sugerencias puede guardar estado sugerido, aun siendo GET. Estados/efectos en [flujo contable](../flows/accounting.md).
