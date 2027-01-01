<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Contexto del proyecto para agentes

- Antes de proponer cambios, leer [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) y [docs/LLM_GUIDE.md](docs/LLM_GUIDE.md). El [índice documental](docs/README.md) enlaza páginas, componentes, flujos y contratos API.
- Documentar y explicar en español. Contrastar las afirmaciones con código, migraciones y pruebas; distinguir implementación local, propuesta y verificación en producción.
- Facturas, Gastos corrientes y Gestoría tienen responsabilidades distintas. Gastos vive en `/admin/gastos` y `/socio/gastos`, no dentro de Facturas. Decisión 01-01-2027: gastos anotados son salidas ya pagadas; Pagos operativo retirado, sin segunda ejecución ni deudas derivadas. Conservar APIs compartidas bajo `/api/pagos`, históricos y controles de Facturas/anticipos; no borrar datos ni crear pagos ficticios. [Alcance](docs/flows/payments.md#retirada-del-módulo-operativo-de-pagos).
- La modularización es incremental: solo Cupones admite desactivación comercial completa. No introducir multitenancy ni cobro comercial como parte implícita de otro cambio.
- Perfil laboral: empleado solo consulta sus datos; ADMIN/PARTNER gestionan. Vacaciones por fecha de alta y días naturales, no por turnos de caja. Nóminas privadas y activación con migración/bucket: [flujo](docs/flows/employee-profile.md).
- Revisar `git status` y conservar trabajo previo. No consultar datos reales ni ejecutar seeds, migraciones o reparaciones por defecto; un GET de sugerencias de Gestoría puede escribir.
- Seguridad por fases: Auth.js y repositorio público conservados; no activar RRHH restringido sin confirmar responsables ni imponer MFA antes de enrolamiento/recuperación. GET de descarga de nómina ahora escribe auditoría. [Plan y límites](docs/security-hardening.md).
- No añadir proveedores de seguridad: usar Supabase/PostgreSQL existente, no Redis. Migración de contadores aplicada/verificada con autorización en la base configurada; backend PostgreSQL y vinculación de passkeys siguen apagados hasta activación separada. No editar el SQL ya aplicado. Ensayo local Docker sin datos reales; no exigir un tercer proyecto de pago. Preservar operativa y contraseñas.
- Al cambiar comportamiento, actualizar las fichas afectadas y su flujo; registrar evidencia y límites en [docs/maintenance.md](docs/maintenance.md). Los recuentos/resultados documentados son instantáneas, no garantías del árbol actual.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
