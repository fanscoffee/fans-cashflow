# EmployeeWeeklySchedule

Fuente: [`employees/employee-weekly-schedule.tsx`](../../src/components/employees/employee-weekly-schedule.tsx). Cliente; `manage=false`. La API comprueba permisos, no confía en esta prop.

- Gestores: calendario lunes–domingo con todos los empleados, selección de semana, paleta de personas, bloques por día y hora, colores/columnas para simultáneos, totales por persona y día.
- Arrastrar una persona crea un bloque de cuatro horas; arrastrar un bloque conserva su duración y ajusta la posición a 15 minutos. El formulario permite añadir, cambiar empleado/fecha/horas y eliminar sin arrastrar; admite varios bloques no solapados por persona/día.
- Ventana visual inicial 06:00–23:00, configurable 00:00–24:00. Se amplía para no ocultar bloques. En pantallas estrechas hay desplazamiento horizontal; no se ha verificado arrastre táctil nativo, usar formulario.
- Cobertura exacta por cambios de entrada/salida: verde con personas asignadas, gris sin bloques, contador de simultáneos. No hay horario comercial ni dotación mínima configurados; no clasifica una franja sin personal como incumplimiento.
- Vacaciones aparecen por día; asignaciones incompatibles se señalan y no cuentan como cobertura disponible. Publicar las rechaza. Si se registran vacaciones después de publicar, recargar muestra el conflicto.
- Festivos: una marca por fecha para el local/semana. Planificar no acredita asistencia. En festivos publicados ya transcurridos se ofrece «Confirmar festivo trabajado» por persona/fecha, no por bloque; requiere confirmación y no duplica días. Los cambios de calendario no revierten trabajo confirmado.
- Empleado: misma vista con sus bloques e identidad/ausencias exclusivamente, sin paleta, edición, publicación ni asistencia; los compañeros se filtran en la consulta del servidor.

GET `/api/empleados/horarios?week=YYYY-MM-DD` con `no-store` y AbortController. Respuestas antiguas/abortadas no sustituyen otra semana. Estado de carga/error y reintento; semanas inexistentes se muestran como no publicadas sin escribir.

Las ediciones son **locales y no persistentes** hasta «Guardar y publicar semana» (PUT). Se envían semana completa y `expectedRevision`; el servidor publica atómicamente. No es un autosave ni un borrador compartido. Un 409 conserva los cambios y permite recargar explícitamente; antes de descartar/cambiar semana se pide confirmación. `beforeunload` avisa al salir con cambios. Alternar Calendario/Perfiles en Equipo mantiene montado el calendario y su borrador local.

POST confirma asistencia de un festivo publicado, sin alterar notas/horario de jornadas existentes. No se ofrece durante ediciones sin publicar. Una confirmación repetida informa de que ya estaba registrado.

[Flujo y límites](../flows/employee-profile.md#calendario-semanal-publicado) · [API](../api/employee-profile.md).
