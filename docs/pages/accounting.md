# `/gestoria`

Fuente: [`gestoria/page.tsx`](../../src/app/(dashboard)/gestoria/page.tsx). Cliente sin estado propio; cabecera + [AccountingPanel](../components/accounting-panel.md).

ADMIN/PARTNER. El panel implementa lista/paginación/búsqueda/fecha, captura OCR/manual, editar/borrar, revisar sugerencias, vincular/desvincular y exportación por rango.

Pantalla no es un rol «GESTORIA» ni convierte automáticamente una captura en factura pagable. Abrir sugerencias puede guardar estado sugerido, aun siendo GET. Estados/efectos en [flujo contable](../flows/accounting.md).
