# API — maestros, recepciones y conteos

19 archivos. **S** sesión, **G** gestores; borrado especial de producto/proveedor en `canDeleteInventoryItems`. [Catálogo](../flows/catalog.md) · [recepciones](../flows/receipts.md) · [conteos](../flows/physical-counts.md).

| URL | Métodos / acceso | Contrato y persistencia | Fuente |
|---|---|---|---|
| `/api/inventario/catalogos` | GET S, POST G | Tipo opcional; alta type/value/description/codePrefix. Tipos/valores y prefijo únicos | [route](../../src/app/api/inventario/catalogos/route.ts) |
| `/api/inventario/catalogos/[id]` | PATCH G, DELETE A | Editar valor/estado; DELETE desactiva o `permanent=true` borra comprobando referencias de producto | [route](../../src/app/api/inventario/catalogos/[id]/route.ts) |
| `/api/inventario/productos` | GET S, POST G | Listado paginado/filtros; alta esquema permitido, flags/precio/código derivados y confirmación de duplicados | [route](../../src/app/api/inventario/productos/route.ts) |
| `/api/inventario/productos/[id]` | GET S, PATCH G, DELETE especial | Detalle, actualizar campos salvo identidad tipo/familia/código, eliminar sujeto a historial/dependencias | [route](../../src/app/api/inventario/productos/[id]/route.ts) |
| `/api/inventario/productos/codigo` | GET G | itemType/family → propuesta TT-FFF-NNN, sin reservar | [route](../../src/app/api/inventario/productos/codigo/route.ts) |
| `/api/inventario/productos/duplicados` | GET G | Descripción/EAN → candidatos; no fusión ni escritura | [route](../../src/app/api/inventario/productos/duplicados/route.ts) |
| `/api/inventario/productos/[id]/proveedores` | GET S; POST, PATCH, DELETE G | Asociación: supplierId o relationId, referencia/coste/plazo/mínimo/principal/activo. Borra relación por query relationId, no proveedor | [route](../../src/app/api/inventario/productos/[id]/proveedores/route.ts) |
| `/api/inventario/proveedores` | GET S, POST G | Filtros/paginación; alta validada, NIF único. Datos bancarios saneados para otros roles | [route](../../src/app/api/inventario/proveedores/route.ts) |
| `/api/inventario/proveedores/[id]` | GET S, PATCH G, DELETE especial | Detalle saneado, edición con unicidad fiscal y borrado con dependencias | [route](../../src/app/api/inventario/proveedores/[id]/route.ts) |
| `/api/inventario/recepciones` | GET S, POST G/EMPLOYEE | Filtros código/proveedor/rango/revisión y paginado repeatable-read; alta 1–500 líneas válidas, sin publicar stock | [route](../../src/app/api/inventario/recepciones/route.ts) |
| `/api/inventario/recepciones/productos` | GET S | supplierId → comprables activos asociados; no equivale a cualquier producto | [route](../../src/app/api/inventario/recepciones/productos/route.ts) |
| `/api/inventario/recepciones/[id]` | GET S; PATCH, DELETE G | Editar solo libre, sustituye líneas y resetea revisión; borrar libre cascade de líneas; sin ledger | [route](../../src/app/api/inventario/recepciones/[id]/route.ts) |
| `/api/inventario/recepciones/[id]/revision` | PATCH G | `{reviewed,updatedAt}` requerido para concurrencia; fecha/usuario, conserva updatedAt de contenido | [route](../../src/app/api/inventario/recepciones/[id]/revision/route.ts) |
| `/api/inventario/inventario-fisico` | GET, POST G | Lista; alta conteo del mes actual con fecha servidor, líneas únicas/cantidades no negativas, sin ledger | [route](../../src/app/api/inventario/inventario-fisico/route.ts) |
| `/api/inventario/inventario-fisico/productos` | GET G | Productos elegibles con nombres de proveedores para conteo | [route](../../src/app/api/inventario/inventario-fisico/productos/route.ts) |
| `/api/inventario/inventario-fisico/[id]` | GET/PATCH G, DELETE A | Detalle, reemplazo de líneas/notas y borrado con cascade; cantidades independientes | [route](../../src/app/api/inventario/inventario-fisico/[id]/route.ts) |
| `/api/inventario/inventario-fisico/[id]/comparacion` | GET G | Conteo anterior + recibido convertido − actual base, sin producción/merma | [route](../../src/app/api/inventario/inventario-fisico/[id]/comparacion/route.ts) |
| `/api/dashboard/venta-inventario` | GET G | month/year → teórica/real/variaciones y estado OK/INCOMPLETE, sin escribir ajustes | [route](../../src/app/api/dashboard/venta-inventario/route.ts) |
| `/api/dashboard/export-gestoria` | GET G | month/year → XLSX operativo, filtros de estados y fechas de devengo/emisión | [route](../../src/app/api/dashboard/export-gestoria/route.ts) |

Validaciones: [product-input](../../src/lib/product-input.ts), [suppliers](../../src/lib/suppliers.ts), [reception-input](../../src/lib/reception-input.ts), [physical-inventory-input](../../src/lib/physical-inventory-input.ts). Exportaciones en [flujo dedicado](../flows/exports.md).
