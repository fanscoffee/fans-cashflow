# EmployeeWeeklySchedule

Fuente: [`employees/employee-weekly-schedule.tsx`](../../src/components/employees/employee-weekly-schedule.tsx). Cliente; `manage=false`, `userId?:string`. Con `userId` siempre fuerza modo consulta de esa persona, aunque el caller pase `manage`; la API comprueba propiedad/rol, no confía en props.

- Gestores: calendario lunes–domingo con empleados de acceso activo (`authVersion >= 0`), selección de semana, paleta de personas, bloques por día y hora, colores/columnas para simultáneos, totales por persona y día. Las cuentas revocadas no aparecen en paleta, bloques, cobertura ni indicadores de vacaciones.
- Arrastrar una persona crea un bloque de hasta cuatro horas, limitado por el cierre de las 21:30; arrastrar el centro conserva la duración y ajusta la posición a 15 minutos dentro de 06:30–21:30. El formulario sigue disponible para persona/fecha/horas y eliminar, sin arrastrar.
- Tiradores superior/inferior permiten adelantar/retrasar entrada o salida **sin abrir formulario**, con ratón o Pointer Events táctiles. Previsualización de horas, cobertura y totales en pasos de 15 minutos; soltar aplica al borrador, sin publicar. Los límites impiden cruzar el otro borde o invadir turnos de la misma persona; se mantienen registros históricos más cortos/fuera de franja. Arriba/abajo en un tirador ajusta 15 minutos; Escape, cancelación o pérdida de captura descartan el gesto. Un clic sin movimiento no marca cambios.
- Si el formulario está abierto sin modificar, un tirador lo cierra sin confirmación adicional. Si contiene cambios sin aplicar, exige confirmar descarte antes de redimensionar; rechazar conserva esos campos.
- Franja habitual **06:30–21:30**, sin selectores que exijan reajustarla cada vez; etiquetas de ambos extremos y horas intermedias. Solo se amplía al cargar registros anteriores fuera de franja, con aviso y sin recortarlos. Los nuevos bloques/formulario y desplazamientos usan la franja del local; la API conserva su contrato de minutos de día completo para compatibilidad histórica.
- En pantallas estrechas hay desplazamiento horizontal. No se ha verificado navegador real/arrastre táctil; formulario y teclado son alternativas disponibles.
- Cobertura exacta por cambios de entrada/salida: verde con personas asignadas, gris sin bloques, contador de simultáneos. Franja del local definida, pero sin dotación mínima; no clasifica automáticamente una franja sin personal como incumplimiento.
- Vacaciones aparecen por día; asignaciones incompatibles se señalan y no cuentan como cobertura disponible. Publicar las rechaza. Si se registran vacaciones después de publicar, recargar muestra el conflicto.
- Festivos: una marca por fecha para el local/semana. Planificar no acredita asistencia. En festivos publicados ya transcurridos se ofrece «Confirmar festivo trabajado» por persona/fecha, no por bloque; requiere confirmación y no duplica días. Los cambios de calendario no revierten trabajo confirmado.
- Empleado: misma vista con sus bloques e identidad/ausencias exclusivamente, sin paleta, edición, publicación ni asistencia; los compañeros se filtran en la consulta del servidor.
- Perfil individual de un gestor: usa `userId` de la persona seleccionada, no el ID del socio ni el equipo completo. No ofrece controles de gestión; para editar se usa el calendario conjunto. Si no tiene bloques publicados, muestra un estado vacío explícito, sin sustituirlos por jornadas antiguas.

GET `/api/empleados/horarios?week=YYYY-MM-DD`, más `userId` si se consulta un perfil, con `no-store` y AbortController. Respuestas antiguas/abortadas no sustituyen otra semana/persona. Estado de carga/error y reintento; semanas inexistentes se muestran como no publicadas sin escribir.

Las ediciones son **locales y no persistentes** hasta «Guardar y publicar semana» (PUT). Se envían semana completa y `expectedRevision`; el servidor publica atómicamente. No es un autosave ni un borrador compartido. Un 409 conserva los cambios y permite recargar explícitamente; antes de descartar/cambiar semana se pide confirmación. `beforeunload` avisa al salir con cambios. Alternar Calendario/Perfiles en Equipo mantiene montado el calendario y su borrador local.

El filtro de acceso se aplica en servidor, no por nombre ni solo en interfaz. Calendario conjunto y selector de Perfiles y nóminas excluyen revocados. Las consultas individuales por ID autorizado de un gestor conservan sus bloques históricos sin volver a incluirlos en los listados. Publicar/confirmar festivos para una cuenta revocada sigue dando 409. Reactivar la cuenta vuelve a incluirla sin borrar/recrear perfiles.

POST confirma asistencia de un festivo publicado, sin alterar notas/horario de jornadas existentes. No se ofrece durante ediciones sin publicar. Una confirmación repetida informa de que ya estaba registrado.

[Flujo y límites](../flows/employee-profile.md#calendario-semanal-publicado) · [API](../api/employee-profile.md).
