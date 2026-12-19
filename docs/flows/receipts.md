# Registro, revisión y eliminación de recepciones

## Entrada

EMPLOYEE desde recepciones (inicialmente alta) o gestor desde inventario → ReceiptForm. Manual o foto/PDF; [OCR](../integrations.md) se procesa en navegador, intenta identificar proveedor/productos y propone cantidades/precios.

Usuario revisa no asociados/IVA/importes, selecciona producto o genérico, corrige fecha/código, cantidad recibida, precio sin IVA, lote/caducidad y transporte. OCR incompleto/discrepancias bloquean submit en UI hasta corregir; no garantizan exactitud fiscal de documento.

## Guardado

ReceiptForm valida → callback ReceiptsPanel → POST recepciones. Sesión G/EMPLOYEE; servidor [reception-input](../../src/lib/reception-input.ts)/[receptions](../../src/lib/receptions.ts) valida proveedor, código único por proveedor, 1–500 líneas, cantidades/precios y asociación.

Crea Receipt/ReceiptLine con receptor de sesión. Genérico guarda descripción/IVA y productId null, no crea Product. Envases por peso informativos. **Ninguna de estas escrituras publica InventoryTransaction/Balance.**

Éxito vuelve al listado y recarga; error conserva mensaje/formulario; cancelar descarta formulario sin escritura. Original OCR no se guarda.

## Consulta y edición

GET lista paginada/filtros en repeatable-read; cualquier sesión autorizada por handler puede consultar, no solo el receptor. Detalle muestra importes, revisión y vínculo.

Gestor edita libre por PATCH; sustituye líneas y limpia reviewedAt/reviewedById. Factura vinculada bloquea editar/borrar. No hay ledger que «revertir» al editar.

## Revisión

Checkbox con canReview → PATCH revision `{reviewed,updatedAt}`. Servidor compara versión de contenido, marca/revoca revisión conservando updatedAt de contenido. Conflicto devuelve error y exige recargar; no es autorización de factura ni bloqueo de pagos.

## Eliminación

Gestor → confirmar → DELETE libre; borra líneas en cascada, sin cambios de stock. Si se vinculó en paralelo o tiene factura, conflicto. Cancelar confirmación no escribe.

Totales/transporte: [receipt-amounts](../../src/lib/receipt-amounts.ts); bruto OCR de preparación puede no coincidir con reconstrucción persistida porque transporte no recibe IVA automático. [API](../api/inventory.md) · [manual](../manual-usuario-recepciones-facturas.md).
