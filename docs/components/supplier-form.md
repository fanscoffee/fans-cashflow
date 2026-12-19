# SupplierForm y auxiliares

Fuente: [`inventory/supplier-form.tsx`](../../src/components/inventory/supplier-form.tsx). Cliente de SuppliersPanel. Props `initialValues?`, `onSubmit`, `onCancel`, `saving`.

RHF/Zod para identificación fiscal, contacto/dirección, condiciones/pedido/plazo, IBAN, ratings y estado. Convierte vacíos/números en submit y delega persistencia; sin fetch propio. Guardar valida, cancelar no escribe; estado del formulario/saving/error por campo. No copiar NIF/IBAN reales como ejemplo.

## Section

`title,defaultOpen=false,children`; estado open local, botón despliega; sin peticiones.

## TextField

`label,name:keyof SupplierFormValues,register,placeholder,error?,type="text"`; input etiquetado registrado, sin estado propio.

## NumberField

`label,name,register,placeholder,error?,step?`; input número, parseo del padre.

## RatingField

`label,name,register,value?`; control de valoración, no almacena autónomamente.

## TextareaField

`label,name,register,placeholder,error?`; área de texto etiquetada, sin efectos.

Los auxiliares reutilizan registro/errores RHF; los límites exactos están en schema local y [suppliers.ts](../../src/lib/suppliers.ts). [Flujo](../flows/catalog.md).
