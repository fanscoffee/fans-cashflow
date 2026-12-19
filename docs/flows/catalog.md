# Maestros, precios y asociaciones

## Productos

Gestor en inventario → nueva/editar → ProductForm. Carga catálogos; código propuesto por tipo/familia, búsqueda de duplicados por descripción/EAN; usuario confirma candidatos. Submit RHF/Zod → padre POST/PATCH productos → [product-input](../../src/lib/product-input.ts), [product-code](../../src/lib/product-code.ts), [product-pricing](../../src/lib/product-pricing.ts).

Servidor deriva flags de tipo y precios, verifica catálogos/código y unicidad; alta recalcula correlativo con reintento de colisión, la propuesta GET no reserva. PATCH no cambia tipo/familia/código. Éxito cierra formulario/refresca; error conserva contexto; cancelar no escribe.

Campos calculados de margen/coste/IVA no deben sustituirse por fórmulas de recargo. Reglas y redondeos en [business-rules](../business-rules.md).

## Borrado

ProductActions → confirmar → DELETE. Servidor exige ADMIN o excepción nominal PARTNER definida en [inventory-permissions](../../src/lib/inventory-permissions.ts), más ausencia de dependencias/historia. El nombre personal no se reproduce. Error por relaciones no autoriza borrarlas en cascada manualmente. Éxito recarga.

## Proveedores

SuppliersPanel/SupplierForm → POST/PATCH con NIF único, identificación/contacto/condiciones/banco/ratings; valida y persiste Supplier. Lecturas a otros roles se sanean sin banco. DELETE aplica permiso especial y dependencias; error visible.

No usar valores reales de proveedor como fixtures nuevos ni copiar NIF/IBAN a esta documentación.

## Asociaciones proveedor-producto

Desde producto → SupplierProductPanel: GET relaciones y activos; asignar POST con precio/referencia/plazo/mínimo/principal, marcar principal PATCH y retirar DELETE relationId. Unicidad proveedor/producto y coordinación de principal. Cancelar asignación/reset o cerrar no borra relación existente. Precio de relación no es automáticamente nueva valoración de ficha.

## Catálogos

CatalogManager selecciona tipo, añade valor/prefijo → POST G. Desactivar DELETE solo ADMIN, reactivar PATCH G; permanente también ADMIN, requiere flag y comprobación de uso. UI puede ofrecer DELETE a PARTNER y recibir 403. No confundir strings de catálogo con enums técnicos ingleses.

Buscar/filtrar/paginar productos/proveedores solo hace GET; columnas elegidas son estado local. Inventario/recetas/recepciones son vistas internas, no rutas nuevas.

[API de maestros](../api/inventory.md) · [componentes](../components/inventory-page.md).
