# `/empleado` — apertura y gestión de turno

Fuente: [`empleado/page.tsx`](../../src/app/(dashboard)/empleado/page.tsx). Cliente. Sesión activa carga GET shifts + fund; `load` se vuelve a usar tras mutaciones.

Estado: turnos/loading, mensajes, ID cerrando, fondo y fecha. Componentes: [OpenShiftForm](../components/open-shift-form.md), [ShiftCard](../components/shift-card.md), [PasskeyManager](../components/passkey-manager.md), cabecera.

| Acción | Handler / efecto |
|---|---|
| Fecha y abrir mañana/tarde | `onSubmitShift` → POST shifts; RHF y turno abierto bloquean; éxito recarga fondo/lista |
| Editar ingresos, gasto actual/legacy, producción/merma | Delegado a ShiftCard y panel operativo; callback recarga |
| Cerrar con ticket / sin información | `handleCloseShift` → PATCH turno con status, close/revisión; error conserva modal |
| Reabrir | `handleReopenShift` → PATCH ABIERTO; servidor exige PARTNER/último |
| Registrar/borrar passkey | Gestor de credenciales propias |

EMPLOYEE ve su abierto y último cerrado; ADMIN en esta UI es lectura. El servidor tiene su propia matriz, más amplia en ciertas acciones. `useAutoLogout` se activa aquí y en [Perfil](employee-profile.md) para EMPLOYEE: 2 minutos sin actividad → logout. Inputs/acciones y cancelaciones se detallan en los componentes.

[Turnos y fondo](../flows/shifts-fund.md) · [Producción](../flows/production.md).
