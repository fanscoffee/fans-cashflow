# `/obrador/perfil` — Perfil de Obrador

Fuente: [`obrador/perfil/page.tsx`](../../src/app/(dashboard)/obrador/perfil/page.tsx). Página servidor que reutiliza [EmployeeAreaPage](../components/employee-area-page.md), sin formulario ni API paralelos.

BAKERY/OBRADOR accede desde **Perfil** en escritorio/móvil. Mantiene su inicio y acceso a Encargos; no obtiene turno de caja, recepciones ni gestión de Equipo. Proxy permite este destino exacto y exige sesión; APIs comprueban rol y propiedad independientemente de la navegación.

Los mismos cuatro apartados que [Cafetería](employee-profile.md): nóminas privadas propias, Mi horario publicado, Días trabajados y festivos y Vacaciones. ID siempre de la sesión, sin directorio ni datos de compañeros. Sin escrituras, solicitudes ni edición de horarios; cierre por inactividad de dos minutos en esta pantalla.

ADMIN/PARTNER gestionan la información desde **Gestión → Equipo → Obrador**. Requiere fecha real de entrada explícita; no se crean perfiles ni saldos inventados al abrir. Calendario 06:30–21:30, bloques partidos, publicación independiente de Cafetería. Mismas reglas de vacaciones/compensación y documentos privados; no se cambia modo RRHH ni responsables.

**Implementación local:** [migración de equipos aplicada/verificada con autorización el 31-12-2026](../flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada), 45 migraciones completas sin pendientes/fallidas. Código aún sin commit/push ni despliegue; no se han creado perfiles/semanas de prueba ni consultado filas laborales para verificar.
