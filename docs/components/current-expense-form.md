# CurrentExpenseForm

Fuente: [`inventory/current-expense-form.tsx`](../../src/components/inventory/current-expense-form.tsx). Cliente en turno o seguimiento.

Props `expense?:CurrentExpense`, `shiftId?`, `defaultEntity=COFFEE_SHOP`, `defaultSelection?:{categoryId,creditorId}`, `onCancel`, `onSaved(selection & {entity})` síncrono/Promise.

Estado valores iniciales/current, opciones/error de carga, error/saving. Efecto GET gastos de turno o configuración de entidad con abort; excluye acreedores de mercancía, propone categoría de personal en turno. Al editar enfoca título.

Acciones: entidad/categoría/acreedor/concepto/fecha/importe/justificante; cambiar entidad limpia selección de acreedor. Guardar POST turno/gastos o pagos/gastos, editar PATCH diferencias + updatedAt; si no hay cambios llama onCancel sin petición. Éxito espera callback; error visible. Cancelar no escribe; reintento de opciones según controles de fuente.

En turno oculta entidad/justificante y alta usa fecha actual; servidor fuerza cafetería/sin justificante. Fuera turno exige acreedor según clasificación y concepto significativo. Informa de registro directo sin autorización y pago separado; al editar no solicita reaprobar. Campos/labels, required y bloqueo por loading/saving. [Gastos](../flows/payments.md).
