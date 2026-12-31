# FundCorrectionPanel

Fuente: [`fund-correction-panel.tsx`](../../src/components/fund-correction-panel.tsx). Cliente; recibe `addition`, `onCancel`, `onSaved`. Lo monta Fondo para una aportación; la autorización real permanece en servidor.

- Importe positivo de hasta dos decimales y motivo obligatorio; no escribe al editar.
- **Revisar corrección** solicita GET individual con importe y `no-store`. Muestra anterior/nuevo/diferencia, fondo actual/resultante y turno abierto o incorporación pendiente; advierte si deja saldo negativo. Aclara que no retira dinero físico ni cambia cierres/ventas/gastos.
- Cambiar importe/motivo elimina la revisión. **Confirmar corrección** envía PATCH con revisión, importe e impacto recibidos del servidor; actor de sesión, no del cliente.
- Durante petición deshabilita campos/cancelación/confirmación. Error conserva inputs, descarta preview y exige revisar otra vez; no reintenta escrituras automáticamente. Cancelar antes de guardar no escribe.
- Éxito notifica al padre, que cierra panel y recarga fondo/lista. Una recarga fallida posterior no se confunde con fallo de escritura ni permite repetir ciegamente.

Sección inline etiquetada y formularios nativos, no modal con focus trap. No prueba de navegador/táctil. [Página](../pages/fund.md) · [API](../api/shifts.md#rectificación-de-aportaciones) · [Flujo/migración](../flows/shifts-fund.md#activación-de-rectificaciones).
