# ShiftCloseModal y InputField

Fuente: [`shift-close-modal.tsx`](../../src/components/shift-close-modal.tsx). Cliente de ShiftCard.

Props: `shift:Shift`, `initialClose?:ShiftClose|null`, `requirePhoto=true`, `onCancel`, `onSubmit(data):Promise<void|boolean|string>`, `submitError?:string`, `saving:boolean`.

Estado: campos inicializados desde ticket/turno, OCR estado/error/completado y nombre archivo. Sin fetch propio; Tesseract local + recortes canvas, worker terminado en finally. Lecturas OCR rellenan valores, usuario los corrige.

| Acción | Condiciones / resultado |
|---|---|
| Cámara/seleccionar imagen | `handleImage`, múltiples pasadas con fallback de recorte; error no guarda foto |
| Cambiar campos/importes/fechas | Estado local; diferencias efectivo/tarjeta recalculadas |
| Confirmar revisiones producción/merma | Ambas necesarias |
| Confirmar cierre | OCR completado o !requirePhoto, campos presentes y observación si descuadre; callback padre hace PATCH |
| Sin información | Confirmación nativa + ambas revisiones; callback con noInformation |
| Cerrar/cancelar | `onCancel`, sin escribir |

Errores OCR y submit visibles; saving bloquea controles de confirmación. La foto no se persiste ni se prueba su existencia en API.

## InputField

Props `label`, `value`, `onChange(string)`, `type="text"` (text/number/datetime-local), `required=true`, `allowNegative=false`. Label envolvente; step 0.01/min 0 para número salvo negativos. `required` identifica visualmente, la validación principal la calcula el modal. Sin estado/efecto/HTTP.

[Reglas de turno](../flows/shifts-fund.md).
