# AccountingCaptureDetails

Fuente: [`accounting/accounting-capture-details.tsx`](../../src/components/accounting/accounting-capture-details.tsx). Presentacional, importado por el cliente [AccountingReconciliationPanel](accounting-reconciliation-panel.md). Prop `capture: AccountingCaptureDetailsData`; sin estado, efectos, peticiones, campos editables ni acciones de escritura.

Muestra los datos **ya guardados** de la captura:

- Fecha de factura y fecha de registro separadas, con calendario UTC para no desplazar el día de factura por zona horaria.
- Concepto, entidad original de la captura, tipo, origen OCR/manual y forma de pago como metadato documental.
- Desglose no vacío de base exenta, IVA 21/10/4/2 y otros tipos válidos mediante `readOtherVatTaxes`.
- Base/IVA totales, retención IRPF y total persistidos. No recalcula cuotas OCR, totales ni diferencias con albaranes.

Campos opcionales para respuestas históricas incompletas: dato ausente/inválido muestra «No informado/a» o «Pendiente de clasificar» en vez de inventar ceros, entidad o fechas. Un cero real sí se muestra como 0.00 €. Filas de IVA sin base ni cuota se omiten; sin filas muestra ausencia de desglose informado. Texto escapado por React; no interpreta HTML ni muestra texto OCR bruto.

Visible antes/durante la selección, también para capturas vinculadas y gastos/servicios. La entidad mostrada es la **original**, no el selector de entidad de la factura operativa que se creará. Seleccionar albaranes/transporte/entidad no modifica este resumen ni realiza consultas adicionales.

El endpoint de sugerencias ya entrega esos campos, sin ampliar consultas ni permisos. Su efecto auxiliar histórico al abrir no cambia; no confundir este componente de consulta con afirmar que el GET completo nunca escribe. [Flujo](../flows/accounting.md#abrir-sugerencias), [pruebas](../../src/components/accounting/__tests__/accounting-capture-details.test.tsx).
