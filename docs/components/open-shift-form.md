# OpenShiftForm

Fuente: [`open-shift-form.tsx`](../../src/components/open-shift-form.tsx). Cliente de EmployeePage. Props `openingFund:number`, `hasOpenShift:boolean`, `dateStr:string`, `userRole?:string`, `onDateChange?:(date:string)=>void`, `onSubmit:(data:ShiftFormData)=>Promise<void>`.

RHF + shiftSchema: franja mañana/tarde obligatoria. Fecha controlada por padre; empleado la ve readOnly, gestor puede cambiar. Apertura muestra fondo calculado, no input autoritativo.

Abrir turno llama callback, no fetch propio. Turno ya abierto bloquea apertura; errores/submitting del formulario y mensajes del padre. Sin efecto de carga propio. Restricción de fecha UI no se repite íntegramente en servidor. [Turnos](../flows/shifts-fund.md).
