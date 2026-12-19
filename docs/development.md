# Desarrollo seguro

## Preparación

1. Leer [AGENTS.md](../AGENTS.md), [contexto](PROJECT_CONTEXT.md) y guías Next instaladas pertinentes.
2. Usar Node/pnpm fijados en [mise.toml](../mise.toml) y [package.json](../package.json).
3. Instalar con lockfile solo cuando esté autorizado: `pnpm install --frozen-lockfile` ejecuta `postinstall` (`prisma generate`).
4. Configurar variables por finalidad en [configuration.md](configuration.md), con entorno de datos aislado.

Esta tarea documental no instaló dependencias, no inició servidor ni ejecutó generación/migraciones.

## Scripts disponibles

| Comando | Efecto / precaución |
|---|---|
| `pnpm dev` | Next dev; puede reañadir bloque de AGENTS.md |
| `pnpm build` | `prisma generate && NODE_ENV=production next build`; generación y posible evaluación de código; no usar como análisis inocuo |
| `pnpm start` | Servidor de build existente |
| `pnpm lint` | ESLint; sin `--fix` no modifica fuentes |
| `pnpm test` | Vitest watch |
| `pnpm test:run` | Vitest una vez |
| `pnpm test:coverage` | Vitest/cobertura V8; genera artefactos |
| `pnpm db:seed` | Seed con escrituras/cuentas iniciales: **no ejecutar en producción ni copiar datos a docs** |
| `pnpm db:migrate-payments-legacy` | Preparación/migración de pagos legacy; revisar flags y código antes de cualquier ejecución |
| `pnpm db:seed-payments-demo` | Inserta datos demostrativos de pagos; no ejecutar con conexión real |
| `pnpm db:report-accounting-history` | Consulta real y genera informe con datos sensibles; no ejecutar durante investigación estática |
| `pnpm db:check-accounting-reconciliation` | Preflight de conciliación, salida texto/JSON; lectura real por pg |

## Inventario de scripts

| Archivo | Alcance observado / riesgo |
|---|---|
| [fix-double-count.ts](../scripts/fix-double-count.ts) | Repara casos históricos concretos y closedAt; IDs/franjas y escrituras específicas, no reparación genérica |
| [fix-open-shift-fund.ts](../scripts/fix-open-shift-fund.ts) | Recalcula/modifica fondo de turno abierto; escritura directa fuera del flujo UI |
| [inspect-shifts.ts](../scripts/inspect-shifts.ts) | Consulta turnos/aportaciones e imprime datos; lectura real y salida sensible |
| [migrate-payments-legacy.ts](../scripts/migrate-payments-legacy.ts) | Upsert acreedores desde proveedores; facturas sin acreedor pasan a BAKERY/DRAFT/legacy; no conforma automáticamente |
| [seed-payments-demo.ts](../scripts/seed-payments-demo.ts) | Inserta cuentas/facturas demostrativas; no ejecutar contra datos reales |
| [report-accounting-history.ts](../scripts/report-accounting-history.ts) | Informe JSON por defecto, `--text`, `--supplier-id`, `--offset`, `--limit`; extensión bloquea escrituras de modelos, fallback de lectura legacy |
| [check-accounting-reconciliation.ts](../scripts/check-accounting-reconciliation.ts) | Texto por defecto o `--json`; transacción pg READ ONLY para columnas/índices/conteos/integridad/duplicados |

Las reparaciones **no son una API general ni un paso de instalación**. Leer IDs/fechas y escrituras antes de considerarlas. Un nombre «fix» no implica idempotencia ni autorización. Los scripts de informe siguen abriendo una conexión real y pueden imprimir información fiscal, aunque sean de lectura.

No se ejecutaron scripts de datos. Para CLI Prisma/Supabase, consultar `--help` de la versión instalada; no inventar migraciones ni comandos de memoria.

## Cómo cambiar un comportamiento

- UI: localizar [página](pages/README.md), componente y flujo; mantener estados de error/cancelación y callbacks de recarga.
- API: revisar permiso de servidor, propiedad, Zod, aliases y serialización Decimal/Date. `params` se espera con `await`.
- Datos: revisar Prisma **y SQL**, índices parciales/checks; migración revisada contra datos de prueba, no una operación automática sobre remoto.
- Pagos/fondo: conservar segregación, periodos y locks; verificar reversas/auditoría con tests.
- Producción: conservar snapshots/versiones; reversiones append-only.
- OCR: probar parsers con documentos sintéticos, rutas locales y fallback, sin incluir facturas reales.
- Documentación: actualizar las tres capas (página/componente/flujo) y [mantenimiento](maintenance.md), no repetir reglas extensas.

## Verificación recomendada

`pnpm test:run`, `pnpm lint` y, con configuración de prueba preparada, build. No se puede afirmar que un build o despliegue funciona solo porque Vitest pasa. La verificación realizada y las exclusiones están en [testing.md](testing.md).
