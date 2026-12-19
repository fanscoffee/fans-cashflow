# ProductForm y auxiliares

Fuente: [`inventory/product-form.tsx`](../../src/components/inventory/product-form.tsx). Cliente de InventoryPage. Props: `initialValues?`, `onSubmit`, `onCancel`, `saving`; tipos locales describen formulario y salida.

RHF/Zod, watch y precios calculados; estado carga/error de código, duplicados/loading/confirmación/error y catálogos. Efectos cargan catálogos, proponen código por tipo/familia y consultan duplicados con abort. Edición bloquea código/tipo/familia; flags derivados.

Controles: secciones plegables de datos/unidades/precios/stock; selects de catálogo, campos fiscales/costes/factores, flags; aceptar posible duplicado; guardar valida/coacciona y llama padre; cancelar no escribe. Código propuesto no se reserva. Errores Zod por campo, conflicto de código/duplicados y saving; no guarda si faltan datos obligatorios.

## CatalogSelect

Props `label`, `name:keyof ProductFormValues`, `register`, `options:CatalogItem[]`, `placeholder`, `error?`, `locked=false`, `lockedValue?`, `currentValue?`. Select RHF o valor bloqueado; conserva opción histórica necesaria. Sin estado/HTTP propio.

## TextField

`label,name,register,placeholder,error?,type="text",readOnly=false`; input etiquetado y mensaje de error; sin estado/efectos.

## NumberField

`label,name,register,placeholder,error?,step?`; input numérico registrado, sin cálculo/persistencia autónoma.

## CalculatedField

`label,value:number|string|null,decimals=2`; salida de solo lectura y formato de ausencia; sin interacción.

## CheckboxField

`label,name,register,checked?,derived=false`; checkbox/flag derivado, no permite atribuir flags libres si el servidor los calcula.

## Section

`title,defaultOpen=false,children`; estado abierto local y botón de plegado, sin efecto/HTTP. No confundir con Section de SupplierForm.

Todos dependen del formulario padre; validaciones efectivas y fórmula en [catálogo](../flows/catalog.md) y [reglas](../business-rules.md).
