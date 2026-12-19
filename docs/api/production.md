# API — recetas y libro de existencias

13 archivos. Dominio aplica permisos incluso si wrapper solo usa withAuth. [Flujo](../flows/production.md) · [convenciones](README.md).

| URL | Métodos / acceso | Entrada → efecto | Fuente |
|---|---|---|---|
| `/api/inventario/recetas` | GET, POST G | Lista recetas no borradas/versiones; POST producto existente o `mode:"NEW_RECIPE"` con producto PT/SE, componentes y tolerancia; crea versión/producto | [route](../../src/app/api/inventario/recetas/route.ts) |
| `/api/inventario/recetas/[versionId]` | PATCH, DELETE G | Edición/versionado según historia; borrar receta lógico con producción o físico sin ella | [route](../../src/app/api/inventario/recetas/[versionId]/route.ts) |
| `/api/inventario/recetas/[versionId]/activar` | POST G | Activa versión/cierra anterior, snapshot costes y precio producto | [route](../../src/app/api/inventario/recetas/[versionId]/activar/route.ts) |
| `/api/inventario/recetas/[versionId]/desactivar` | POST G | Desactiva versión según servicio y actualiza flag receta del producto | [route](../../src/app/api/inventario/recetas/[versionId]/desactivar/route.ts) |
| `/api/inventario/recetas/[versionId]/calcular-coste` | POST G | Inicializa coste de versión activa que lo necesita; no revalúa silenciosamente historia | [route](../../src/app/api/inventario/recetas/[versionId]/calcular-coste/route.ts) |
| `/api/inventario/operaciones` | GET S no BAKERY | shiftId propio o G sin turno; reúne ubicación/productos/motivos/recetas/saldos/producciones/mermas | [route](../../src/app/api/inventario/operaciones/route.ts) |
| `/api/inventario/existencias` | GET S no BAKERY | Saldos del libro de stock en CAFETERIA; no reconstruye conteos como si fueran movimientos | [route](../../src/app/api/inventario/existencias/route.ts) |
| `/api/inventario/existencias/ajustes` | POST G | productId/targetQuantity no negativa/motivo 3–1000; calcula delta y publica PHYSICAL_ADJUSTMENT | [route](../../src/app/api/inventario/existencias/ajustes/route.ts) |
| `/api/inventario/produccion` | GET, POST dominio | GET según turno/rol; POST producto/cantidad/turno o motivo, consumos/reason/excepción/allowNegative; saldo y producción en transacción | [route](../../src/app/api/inventario/produccion/route.ts) |
| `/api/inventario/produccion/[productionId]/aprobar` | POST G | REVIEW_REQUIRED → APPROVED, sin repetir stock | [route](../../src/app/api/inventario/produccion/[productionId]/aprobar/route.ts) |
| `/api/inventario/produccion/[productionId]/reversar` | POST G | Motivo 3–1000; transacción inversa, marca reversor/fecha | [route](../../src/app/api/inventario/produccion/[productionId]/reversar/route.ts) |
| `/api/inventario/mermas` | GET, POST dominio | GET según turno/rol; POST producto/cantidad/motivo/notas/turno o motivo independiente, publica salida | [route](../../src/app/api/inventario/mermas/route.ts) |
| `/api/inventario/mermas/[wasteId]/reversar` | POST G | Motivo, publica entrada inversa y conserva original | [route](../../src/app/api/inventario/mermas/[wasteId]/reversar/route.ts) |

Fuentes de autorización y transacción: [recipe-control](../../src/lib/recipe-control.ts), [production-control](../../src/lib/production-control.ts), [inventory-ledger](../../src/lib/inventory-ledger.ts). Empleado necesita turno propio abierto sin revisión; fuera turno solo gestor y motivo; override negativo solo gestor. Errores `InventoryDomainError`, Zod o genéricos, no todos con mismo shape.
