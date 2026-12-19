# Recetas, producción, mermas y libro de stock

## Recetas

Gestor → RecipeManager/Editor → POST receta (producto existente o producto nuevo PT/SE) / PATCH versión. Valida componentes activos con stock, cantidades/tolerancia y ausencia de ciclos/autorreferencia; [recipe-control](../../src/lib/recipe-control.ts).

Sin producción histórica, editar puede sustituir componentes de la versión; con producción crea versión nueva y sustituye anterior. Activar congela costes de ingredientes y coste de unidad, actualiza flag/coste/precios del resultado. Desactivar/calcular coste tienen endpoints sin controles dedicados observados en el manager.

Borrar con historia marca deletedAt; sin historia borra receta/versiones, no producto. Confirmación/error/recarga en manager. Cancelar editor no modifica versión.

## Producción

ShiftOperationsPanel expandido → GET operaciones. EMPLOYEE solo turno propio abierto sin revisión; BAKERY excluido; gestor puede fuera turno con motivo.

Formulario producto/cantidad → receta vigente/coste inicializado → consumos reales (por defecto teóricos), motivo de desviación/excepción y permitir negativo solo gestor → POST producción → [production-control](../../src/lib/production-control.ts).

Transacción guarda ProductionEntry/Consumption y publica consumo negativo de ingredientes + entrada positiva del resultado **solo para los productos con control de stock** en [inventory-ledger](../../src/lib/inventory-ledger.ts). Si no hay movimientos elegibles, el registro puede quedar sin transacción de inventario. Stock insuficiente impide salvo override. Sin receta exige excepción y no admite consumo explícito.

Exceso de tolerancia por empleado → REVIEW_REQUIRED, **stock ya publicado**. Gestor queda aprobado. Aprobar solo cambia revisión. Éxito recarga operaciones/turno; error conserva formulario. Cancelar/reset no revierte movimiento ya enviado.

## Merma y ajustes

Merma con motivo activo y producto activo con stock → POST, salida y WasteEntry. `OTRO` exige notas. Mismas restricciones de turno/fuera turno.

Ajuste de gestor fuera turno: cantidad objetivo ≥0 y motivo → delta objetivo−saldo, publica PHYSICAL_ADJUSTMENT. No es «guardar un conteo» ni importa automáticamente recepciones.

## Reversas

Gestor → motivo → POST reversar producción/merma. Servicio crea transacción opuesta, marca reversor/fecha/estado y conserva original; `reversalOfId` único evita duplicación. La reversa utiliza **allowNegative:true**, por lo que puede dejar saldo negativo al retirar producto ya consumido. Aprobar/reversar tiene errores de dominio, no tratar cualquier 200 anterior como permiso permanente.

Revisión de producción/mermas se confirma al cerrar turno y se conserva al reabrir; bloquea registrar nuevas operaciones. [API](../api/production.md) · [Reglas](../business-rules.md).
