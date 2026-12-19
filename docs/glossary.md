# Glosario

| Término | Significado en este repositorio |
|---|---|
| Albarán / recepción | `Receipt` con `ReceiptLine`; evidencia de entrada registrada, no publicación automática de stock |
| Artículo genérico | Línea sin Product, con descripción e IVA, sin alta de catálogo |
| Base | Puede ser base imponible fiscal o unidad base de stock; leer el campo concreto |
| Caja chica | Cuenta `PETTY_CASH` con fondo fijo, arqueo y reposición; no fondo de turno |
| Captura / factura de gestoría | `AccountingInvoice`, datos OCR/manuales independientes |
| Conformar | Autorizar importe de factura operativa para pagos; no vincular ni pagar |
| Desvincular | Quitar relación captura-factura y liberar albaranes, conservando factura |
| Entidad | `BAKERY`/`COFFEE_SHOP`, persistidas OBRADOR/CAFETERIA |
| Factura operativa | `Invoice`, documento con líneas/impuestos, workflow y aplicaciones de pago |
| Fondo | Apertura/cierre heredados de turnos más aportaciones menos gastos |
| Gasto legacy | `Expense`, sin autorización funcional; POST retirado |
| Gasto corriente | `CurrentExpense`, solicitante/autorizador y estado; puede pertenecer a turno o ser extra |
| Gestor | En texto: ADMIN/PARTNER; no un quinto rol |
| Gestoría | Pantallas de capturas/tickets y exportaciones; no rol propio |
| Libro / ledger | `InventoryTransaction`/`InventoryMovement` y `InventoryBalance`, distinto de conteos físicos |
| Margen | Beneficio dividido por precio de venta sin IVA; no recargo sobre coste |
| MP / IN / SE / PT / RV | Tipos de artículo; reglas/flags exactos en `product-types.ts` |
| Pendiente | Depende del dominio: pago, autorización, envío de cupón o revisión; no intercambiarlos |
| Reconciliar | Puede ser albaranes-captura o extracto-pago; son circuitos distintos |
| Reversar | Publicar movimiento inverso y conservar historial |
| SOCIO / EMPLEADO / OBRADOR | Aliases SQL de PARTNER / EMPLOYEE / BAKERY como rol; OBRADOR también entidad |
| TPV / ticket de cierre | Datos declarados/OCR en `ShiftClose`; sin conexión directa al terminal |
| Unit1 / Unit2 | Cantidades independientes de conteo, compra/base; solo Unit2 interviene en comparación |
| VOID | Anulado lógico, excluido de sumas aplicables; no eliminación física |
| Vincular | Confirmar relación humana y, desde albaranes, crear factura nueva |

[Reglas](business-rules.md) · [Datos](data-model.md) · [Índice](README.md).
