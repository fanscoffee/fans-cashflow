# Conteo físico y comparación

Gestores desde InventoryPage → PhysicalInventoryPanel. No es el mismo circuito que ajuste manual de existencias.

1. Nuevo carga productos elegibles con nombres de proveedores.
2. Buscar localmente, introducir cantidad de compra y cantidad base por producto, notas.
3. POST inventario-fisico valida líneas/duplicados/cantidades, fija countedAt actual del servidor y comprueba ausencia de conteo en mes actual.
4. Crea PhysicalInventory/Line; éxito vuelve/refresca, error conserva datos.

Cancelar formulario no escribe. La unicidad mensual no tiene constraint SQL equivalente (solo fecha exacta única): no prometer garantía total frente a altas simultáneas.

Editar GET detalle → PATCH reemplaza líneas/notas, no cambia fecha de alta como si fuera otro mes. Borrar confirma → DELETE cascada líneas, **solo ADMIN**; PARTNER puede ver botón y recibir 403. Las otras acciones son de gestores. Listado paginado y detalle tienen loading/error propios.

## Comparación

Ver comparación → GET `[id]/comparacion`: busca anterior y recepciones entre conteos, convierte comprado con factor/base, y calcula:

`anterior.quantityUnit2 + recibidoBase − actual.quantityUnit2`

quantityUnit1 se conserva, **no se suma ni convierte en el resultado**. Producción/merma no se integra. No hay sincronización al `InventoryBalance`, ni al guardar ni al comparar/borrar.

La comparación mensual de ventas reutiliza conceptos pero filtra productos vendibles/precio/factor y compara con tickets; ventanas diferentes pueden producir desviaciones. [Exportaciones](exports.md).

Fuentes: [API](../api/inventory.md), [physical-inventory-input](../../src/lib/physical-inventory-input.ts), [panel](../components/physical-inventory-panel.md).
