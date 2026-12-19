# AccountingCaptureLinkPanel

Fuente: [`accounting/accounting-capture-link-panel.tsx`](../../src/components/accounting/accounting-capture-link-panel.tsx). Cliente desde factura operativa.

Props `invoiceId`, `onBack`, `onComplete(message)`. Estado factura/capturas/selección/loading/saving/error. Carga GET factura y **primera página de 100 capturas**, no todo el catálogo.

Ofrece capturas sin vínculo de mercancía compatibles por número **o** NIF. Radio/selección + confirmar → POST factura/captura con accountingInvoiceId; servidor exige **ambos** identidad fiscal y número coincidentes. Volver solo cambia vista.

Éxito callback, fallo visible y saving. Este flujo enlaza factura existente; no es POST de captura/albaranes que crea una nueva. [Gestoría](../flows/accounting.md).
