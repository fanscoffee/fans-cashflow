# RecipeEditor

Fuente: [`inventory/recipe-editor.tsx`](../../src/components/inventory/recipe-editor.tsx). Cliente. Props `products:RecipeEditorProduct[]`, `catalogs:Record<string,RecipeEditorCatalog[]>`, `source?:RecipeVersionSource`, `onCancel`, `onSaved(message):Promise<void>`.

Estado producto resultado, tolerancia, componentes, saving/error. Formulario configura PT/SE, familia/sección/unidad/coste/precio según campos, añade/retira ingredientes y cantidad por unidad; coste estimado deriva de selección.

Guardar POST recetas o PATCH `[source.id]`, valida números/selecciones; éxito espera recarga del padre. Cancelar no escribe. Servidor aplica permiso de gestor, ciclos, stock, tipos y versionado; callback no sustituye validación.

No carga por sí mismo productos/catálogos ni modifica consumos históricos. Inputs etiquetados, mensajes y botones disabled durante guardado. [Flujo](../flows/production.md).
