# ShiftCard

Fuente: [`shift-card.tsx`](../../src/components/shift-card.tsx). Cliente de EmployeePage. Props: `shift:Shift`, `userId`, `userRole`, `onSave`, `onClose`, `onReopen`, `canReopen=true`, `closingShift`, `onRefresh`; firmas en fuente/[tipos](../../src/types/shift.ts).

Estado: edición/valores de ingresos, gasto legacy/valores, gasto corriente/última selección/éxito, menú móvil, modal cierre/error. Muestra fondos e ingresos; permisos por rol/propiedad/estado, ADMIN lectura en esta vista.

| Acción | Implementación / cancelación |
|---|---|
| Editar ingresos / guardar / cancelar | Copia valores; `onSave`; cancelar restaura vista. **Cierra editor antes de confirmar respuesta** |
| Gasto legacy editar/borrar | PATCH/DELETE expenses con ID; borrar confirma; recarga. No comprueba `res.ok`, puede aparentar éxito |
| Nuevo/editar gasto actual | CurrentExpenseForm; éxito guarda selección y `onRefresh` |
| Producción/merma | ShiftOperationsPanel; callback refresca |
| Cerrar / editar ticket | ShiftCloseModal, `onClose`; fallo mantiene error, éxito cierra |
| Reabrir | `onReopen`; solo UI permitida y servidor valida último/rol |
| Menú móvil | Alterna opciones; no persiste |

No añadir gasto legacy por POST: responde 410. Reapertura no limpia revisión operativa. Diálogo/cancelación son controles locales; no se ha verificado focus trap. [Cierre](shift-close-modal.md) · [Flujo](../flows/shifts-fund.md).
