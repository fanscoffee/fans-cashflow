# ReceiptAmountsSummary

Fuente: [`inventory/receipt-amounts-summary.tsx`](../../src/components/inventory/receipt-amounts-summary.tsx). Presentacional en formulario/detalle de recepción.

Prop `amounts:ReceiptAmounts` de [receipt-amounts.ts](../../src/lib/receipt-amounts.ts): muestra base, cuotas por tipo, transporte y total. Sin estado/efectos/acciones/peticiones. No recalcula stock ni corrige impuestos de entrada. El transporte de utilidad persistida no recibe IVA automático. [Reglas](../business-rules.md).
