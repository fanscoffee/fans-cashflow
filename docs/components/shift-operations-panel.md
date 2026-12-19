# ShiftOperationsPanel

Fuente: [`inventory/shift-operations-panel.tsx`](../../src/components/inventory/shift-operations-panel.tsx). Cliente de ShiftCard o InventoryPage.

Props `shiftId?`, `isOpen:boolean`, `userRole?`, `onChanged?:()=>Promise<void>`. Estado expandido/payload/loading/saving/error, formulario activo, producto/cantidad/excepción/desviación/consumos reales, motivo/notas/allowNegative/motivo fuera turno.

Al expandir consulta operaciones para turno o global. Controles:

- Producción: producto preparado, cantidad y consumos; valores por defecto teóricos, motivo de desviación/excepción; POST producción.
- Merma: producto/cantidad/motivo/notas; POST mermas.
- Ajuste stock (gestor fuera turno): cantidad **objetivo** y motivo; POST existencias/ajustes.
- Aprobar producción: POST `[productionId]/aprobar`; reversar producción/merma pide motivo y POST reversar.
- Permitir negativo solo gestor; cancelar/reset formulario es local. Éxito recarga y llama onChanged.

Empleado necesita turno propio abierto sin revisión; BAKERY excluido. Fuera turno gestor + motivo. Pendiente de revisión ya publica stock; aprobar no publica de nuevo. Errores visibles y saving bloquea envíos. [Flujo](../flows/production.md).
