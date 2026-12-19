# RecipeManager

Fuente: [`inventory/recipe-manager.tsx`](../../src/components/inventory/recipe-manager.tsx). Cliente sin props.

Estado recetas/productos/catálogos, editor source, loading/saving y mensajes. Carga recetas + catálogos + productos paginando hasta completar; no limitar componentes a la primera página.

Acciones: crear/editar abre RecipeEditor; cancelar vuelve; saved recarga; borrar confirma y DELETE versión seleccionada. Presenta versión vigente, coste estimado/congelado y margen. No inferir botones de activar/desactivar/calcular coste solo porque existan esos endpoints.

El servidor decide borrado lógico con historia o físico sin ella. Errores visibles. Recetas no son todas inmutables: editar sin producciones puede reemplazar misma versión. [Producción](../flows/production.md).
