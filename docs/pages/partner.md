# `/socio` — resumen

Fuente: [`socio/page.tsx`](../../src/app/(dashboard)/socio/page.tsx). Cliente sin estado de dominio; [AppHeader](../components/app-header.md), [Dashboard](../components/dashboard.md), [PasskeyManager](../components/passkey-manager.md).

Dashboard permite mes/año, gráficos y exportaciones CSV/XLSX; incluye comparación venta-inventario. Desde el 02-01-2027 suma Gestoría (todas las capturas por fecha documental) más Gastos corrientes de turno/extra y caja histórica, sin sumar otra vez la factura operativa vinculada. Desglose mensual por origen y calendario diario completo. Gestor de passkeys es personal, no administración de credenciales de otros.

ADMIN/PARTNER autorizados por APIs. Carga, vacíos/errores y fórmulas en [Dashboard](../components/dashboard.md) y [exportaciones](../flows/exports.md). «Resultado del mes» no equivale a beneficio contable ni saldo bancario. Si falla la lectura, se vacían métricas/CSV anteriores y se conservan filtros para reintentar otro periodo.
