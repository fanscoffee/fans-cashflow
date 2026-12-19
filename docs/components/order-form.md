# OrderForm

Fuente: [`orders/order-form.tsx`](../../src/components/orders/order-form.tsx). Cliente desde OrdersPage. Props `initialValues?`, `onSubmit`, `onCancel`, `saving`.

RHF/Zod; convierte Order a fecha/hora local. Controles nombre/teléfono/fecha/hora/destino/comentario; guardar valida campos y entrega OrderFormData al padre, cancelar no escribe. Sin fetch propio.

Teléfono requerido no implica formato E.164. Destino OBRADOR/CAFETERIA obligatorio. Errores por campo, botones disabled por saving; el padre combina fecha/hora para persistir. No hay importe ni líneas de venta. [Flujo](../flows/orders-coupons.md).
