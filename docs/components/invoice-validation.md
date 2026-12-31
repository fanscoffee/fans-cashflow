# InvoiceValidation

Fuente: [`inventory/invoice-validation.tsx`](../../src/components/inventory/invoice-validation.tsx). Cliente dentro del detalle de [InvoicesPanel](invoices-panel.md), también con captura vinculada; no es una pantalla ni un módulo comercial.

El padre solo lo monta para ADMIN/PARTNER con `permissions.canValidate` y workflow DRAFT/IN_REVIEW/ISSUE. Permisos recibidos desde GET detalle, no deducidos solo del rol; las APIs vuelven a exigirlos.

- Presenta total a conformar y retención existente sin permitir editar importes. Si hay retención exige su motivo y conserva el importe.
- Falta adjunto: formulario separado PDF/JPG/PNG, >0 y ≤6 MiB, solo con `canUploadAttachment`. «Guardar adjunto» usa POST `/api/pagos/adjuntos`; no edita, desvincula ni valida. Servidor verifica MIME real/REGISTER; no se exponen claves Storage al cliente.
- Tras subir, actualiza el adjunto en el padre y desmarca revisión. Si falla conserva archivo/error; si el archivo se guardó pero la validación falla no se vuelve a subir automáticamente.
- «Validar factura» requiere adjunto, entidad, versión `updatedAt`, casilla explícita de revisión y confirmación nativa con referencia/total/aviso de no pago. PATCH `/api/inventario/facturas/[id]/conformar`, con versión y distribución total/retención existente.
- Mientras escribe bloquea repetición y botones Volver/Editar/Eliminar/Resolver del detalle. No impide abandonar la página desde enlaces externos. Cancelar la confirmación no envía peticiones.
- 409 `INVOICE_CHANGED`: desmarca/bloquea revisión y ofrece «Recargar factura». Una versión nueva remonta el componente y exige revisar otra vez; no reenvía automáticamente.
- Éxito actualiza estado/metadatos del detalle, conserva vínculos/líneas/adjuntos y recarga listado. No crea pagos ni limpia alertas automáticamente.

Pruebas: [UI integrada](../../src/components/inventory/__tests__/invoices-panel.test.tsx). [Contrato y límites](../flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).
