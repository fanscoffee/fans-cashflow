# `/empleado/recepciones`

Fuente: [`empleado/recepciones/page.tsx`](../../src/app/(dashboard)/empleado/recepciones/page.tsx). Componente servidor, sin consulta propia; [AppHeader](../components/app-header.md) y [ReceiptsPanel](../components/receipts-panel.md) cliente.

Muestra instrucciones y monta `initialView="create"`, `canDelete={false}`, `canEdit={false}`; revisión no habilitada. Permite foto/PDF y registro manual con usuario de sesión. Se puede volver a la lista; no significa que solo se descarguen albaranes propios: las lecturas API tienen alcance de sesión.

Errores, validación de líneas, cancelar y volver tras guardar se documentan en [ReceiptForm](../components/receipt-form.md). Guardar registra recepción, **no actualiza ledger**. [Flujo](../flows/receipts.md).
