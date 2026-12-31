# Manual de usuario: recepciones y facturas

**Aplicación:** Fans Cashflow  
**Versión documental:** 1.2 — pagos/gastos contrastados con el código local el 31-12-2026; no certifica despliegue
**Ámbito:** recepción de mercancía, facturas operativas y capturas de gestoría.

Índice técnico y límites de la revisión: [docs/README.md](README.md).

## 1. Qué cambia

La aplicación distingue entre:

- **Recepción o albarán:** registro de lo recibido. Guardarlo no actualiza automáticamente el libro de existencias.
- **Factura operativa:** la factura que utiliza inventario y conformidad documental; ya no permite registrar sus pagos.
- **Captura de gestoría:** los datos introducidos desde `/gestoria` mediante OCR o manualmente.

Una captura y una factura operativa pueden representar el mismo documento físico,
pero no se duplican. Toda vinculación requiere revisión y confirmación humana.

Reglas importantes:

1. Las sugerencias nunca vinculan nada por sí solas.
2. Una factura operativa puede reunir uno o varios albaranes.
3. Un gasto o servicio puede permanecer únicamente en gestoría.
4. Vincular no conforma ni paga automáticamente la factura.
5. Una factura vinculada no genera una segunda fila por su captura; su inclusión depende del estado y periodo de exportación.
6. No se deben borrar ni fusionar capturas por un aviso de posible duplicado.

## 2. Permisos

| Perfil | Recepciones | Facturas y gestoría | Desvincular |
|---|---|---|---|
| **EMPLEADO** | Registrar entregas | No | No |
| **SOCIO** | Consultar, revisar y gestionar recepciones libres | Crear, revisar y vincular; no editar factura operativa por PATCH | Sí, con motivo |
| **ADMIN** | Gestión de recepciones | Gestión, sujeta a estado y funciones; sin nuevos pagos de facturas | Sí, con motivo |

Los albaranes ya vinculados no se pueden modificar ni eliminar; su marca de revisión es una operación separada. Las capturas
vinculadas no se pueden editar ni eliminar hasta desvincularlas.

## 3. Registrar una recepción

### Perfil EMPLEADO

1. Entrar en **Recepciones** (`/empleado/recepciones`).
2. Tener delante el albarán físico.
3. Seleccionar el **Proveedor**.
4. Introducir el **Código de albarán** exactamente como aparece.
5. Indicar la **Fecha de recepción**.
6. Añadir una línea por cada producto recibido:
   - producto del catálogo o **PRODUCTO GENÉRICO** para una compra puntual;
   - cantidad realmente recibida;
   - coste unitario **sin IVA**;
   - lote y vencimiento, si proceden.
7. Introducir el **Importe de transporte** sin IVA. En albaranes de Mercadona,
   la importación calcula este importe a partir del PVP bruto y del desglose de
   IVA del documento.
8. Revisar el total y pulsar **Registrar recepción**.

### Perfiles SOCIO y ADMIN

Entrar en **Inventario** (`/socio/inventario` o `/admin/inventario`), pulsar
**Recepciones** y después **+ Nueva recepción**.

El proveedor debe seleccionarse antes del producto. La aplicación carga los
productos comprables asociados y calcula el coste con IVA según la ficha del
producto. El coste que se introduce en la recepción es sin IVA.

Para un artículo no inventariable (por ejemplo, decoración de Halloween),
seleccionar **PRODUCTO GENÉRICO** y escribir su descripción, cantidad, coste
unitario sin IVA y porcentaje de IVA. La línea se guarda en el albarán y cuenta
en sus totales, sin crear una ficha en el catálogo ni modificar el stock.

### Buenas prácticas

- Registrar la cantidad recibida, no la cantidad pedida.
- Comprobar el código del albarán antes de guardar.
- No reutilizar un albarán ya registrado.
- Usar las notas para faltas, sustituciones o incidencias de entrega.
- Si no aparece un producto habitual, pedir a un SOCIO o ADMIN que revise el catálogo.

### Registrar una recepción con foto o PDF

En **Nueva recepción**, pulsar **Leer foto / PDF del albarán** y seleccionar una
foto, imagen o PDF. El OCR local intenta completar automáticamente:

- proveedor y número de pedido/albarán;
- fecha de recepción;
- productos y cantidades;
- PVP de cada línea;
- coste de preparación/transporte.

La aplicación intenta asociar cada descripción con los productos comprables del
proveedor. Las líneas que no encuentre quedan pendientes: selecciona un producto
del catálogo o **PRODUCTO GENÉRICO** y confirma su IVA. Para cada línea importada
muestra el PVP bruto, el IVA del producto y el coste unitario sin IVA. También
compara las bases y cuotas calculadas con el desglose fiscal del albarán; si falta
el IVA de un producto o hay diferencias,
no permite guardar hasta corregirlas. Antes de pulsar **Registrar recepción**,
hay que revisar proveedor, productos, cantidades, precios y total. El archivo no
se conserva; solo se guardan los datos confirmados de la recepción.

## 4. Consultar una recepción

El listado permite buscar por código de albarán y filtrar por proveedor y
fechas. El detalle muestra proveedor, fecha, usuario, productos, cantidades,
unidades, lotes, costes con y sin IVA, desglose de IVA, transporte y total.

Cuando existe una factura operativa vinculada aparece el aviso **Factura
vinculada**, el enlace a la captura de gestoría y el bloqueo de modificación o
eliminación.

## 5. Registrar una factura operativa

Las facturas operativas se gestionan desde **Facturas**:

- SOCIO: `/socio/facturas`.
- ADMIN: `/admin/facturas`.

1. Pulsar **+ Nueva factura**.
2. Seleccionar proveedor, entidad y tipo de documento.
3. Completar serie, número, fechas, emisor, NIF y domicilio fiscal.
4. Introducir líneas, impuestos y totales.
5. Si corresponde, seleccionar los albaranes libres del proveedor.
6. Adjuntar el PDF, imagen o foto cuando vaya a conformarse.
7. Revisar alertas y pulsar **Confirmar factura**.

Usar **Compra mercancía** para facturas de productos y albaranes. Usar
**Gasto** para servicios o gastos que no deben generar una factura de mercancía.

Estados habituales:

- **Borrador:** pendiente de revisión o conformidad.
- **En cotejo:** en comprobación.
- **Incidencia:** existen diferencias o alertas.
- **Conformada:** validada documentalmente.
- **Parcialmente conformada:** solo una parte está validada.
- **Anulada:** documento anulado.

Una factura creada desde gestoría queda en **Borrador** o **Incidencia**. La
vinculación nunca la marca automáticamente como conformada.

### Validar una factura ya guardada o vinculada

1. Abrir **Ver factura** desde el listado de Facturas.
2. Revisar datos fiscales, importes, líneas, albaranes y alertas.
3. En **Validación documental**, si falta el original, seleccionar un PDF/JPG/PNG
   de hasta 6 MB y pulsar **Guardar adjunto**. Esto todavía no valida la factura.
4. Marcar la casilla de revisión, pulsar **Validar factura** y aceptar la confirmación.
5. El estado pasa a **Conformada**, o **Parcialmente conformada** si conserva una
   retención, y queda registrada la persona y fecha de validación.

También funciona con captura vinculada, sin editar ni desvincular nada. ADMIN/SOCIO
necesitan permiso de validación; subir el original requiere además permiso de registro.
Si el periodo está cerrado no se puede validar. Si la factura ha cambiado, usar
**Recargar factura** y revisarla de nuevo. No se modifican los totales ni se registra
ningún pago. Un adjunto guardado se conserva aunque se cancele o falle la validación.

## 6. Registrar una captura de gestoría

Solo SOCIO y ADMIN pueden acceder a **Gestoría** (`/gestoria`).

### Leer con OCR

1. Pulsar **Leer factura**.
2. Pulsar **Leer PDF / imagen** y seleccionar el archivo.
3. Revisar fecha, número, proveedor, NIF, bases, IVA, retención y total.
4. Corregir cualquier error del OCR.
5. Seleccionar el tipo:
   - **Compra de mercancía**, si se revisará contra albaranes.
   - **Gasto / servicio**, si permanecerá en gestoría.
6. Pulsar **Guardar factura**.

El OCR se procesa localmente. Se guardan los datos y el texto reconocido; el
archivo original no se conserva como adjunto de la captura de gestoría.

### Entrada manual

1. Pulsar **Entrada manual**.
2. Introducir una fecha válida y las bases/cuotas e IRPF que correspondan.
3. Completar proveedor, NIF, número, concepto y forma de pago. El total se recalcula a partir del desglose fiscal, no se guarda como importe independiente.
4. Seleccionar el tipo de documento.
5. Revisar los totales calculados y guardar.

Si bases, IVA, retención y total no cuadran, se muestra una alerta. Hay que
comprobar la factura original y corregir los importes antes de continuar.

## 7. Vincular una captura con albaranes

Este proceso es para una **compra de mercancía** capturada en gestoría que
corresponde a uno o varios albaranes.

### Revisar sugerencias

En la fila de la captura, abrir la acción de conciliación o vinculación. Se
mostrarán proveedor, candidatos, coincidencias de NIF/nombre, albaranes libres,
puntuaciones, importes, transporte y alertas.

El bloque **Detalles de la factura capturada** permite consultar fecha de factura
y registro, concepto, entidad original, tipo, origen OCR/manual, forma de pago del
documento, bases/cuotas de IVA, retención IRPF y total guardado. No son campos
editables: seleccionar albaranes o cambiar la entidad de destino no modifica la
captura ni sus importes. La forma de pago es información del documento, no un pago
registrado. «No informado» indica que el dato no está disponible; no equivale a cero.

Las sugerencias no crean vínculos automáticamente. Al consultarlas, el servidor
puede guardar el proveedor sugerido y el estado de conciliación; volver sin
confirmar no revierte esos cambios auxiliares.

Si el NIF falta o no coincide, una coincidencia exacta y única del nombre puede
mostrar albaranes para revisión, pero no sustituye la comprobación fiscal.
También se puede seleccionar otro proveedor del catálogo: la lista de albaranes
se recarga y se limpia la selección anterior. Actualizar sugerencias mantiene
el proveedor elegido; esta consulta manual no guarda una asociación.

### Confirmar la vinculación

1. Comprobar que el proveedor coincide con la factura.
2. Comprobar especialmente el NIF.
3. Seleccionar uno o varios albaranes de esa factura.
4. Comparar la base de factura con la base de los albaranes.
5. Decidir si el transporte se incorpora como línea de cargo.
6. Seleccionar la entidad: **Obrador** o **Cafetería**.
7. Revisar el resumen y pulsar **Confirmar vinculación**.
8. Confirmar el aviso de la aplicación.

Si falta el NIF o no coincide con el proveedor, solo se debe continuar con una
excepción comprobada y un motivo claro. No se debe elegir un proveedor solo
porque coincida el importe.

La operación crea una **nueva** factura operativa, agrupa sus líneas, asocia
los albaranes y registra quién y cuándo confirmó. Si hay diferencias, queda en
**Incidencia** y las alertas permanecen visibles.

Si ya existe la factura con la misma identidad, la operación devuelve conflicto:
no la completa. Para enlazar una factura existente se usa el proceso de la sección 8.

Si la pantalla tarda, no se debe pulsar varias veces. Volver al listado y
comprobar primero si el vínculo ya existe.

## 8. Vincular desde una factura operativa

1. Abrir **Facturas** en `/socio/facturas` o `/admin/facturas`.
2. Localizar una factura sin captura vinculada.
3. Pulsar **Vincular captura** en la columna **Gestoría**.
4. Revisar las capturas compatibles por número o NIF.
5. Seleccionar una captura de mercancía sin vínculo.
6. Pulsar **Confirmar vínculo**.

Las capturas de gastos o servicios no aparecen en este selector. La factura no
se conforma automáticamente.

El selector propone por número **o** NIF, pero el servidor exige que coincidan
**ambos** normalizados. Solo se cargan las primeras 100 capturas.

## 9. Gastos y servicios sin albarán

1. Crear o editar la captura desde **Gestoría**.
2. Seleccionar **Gasto / servicio**.
3. Guardar la captura.

La captura queda en gestoría con estado **No aplica** para conciliación de
albaranes. No hay que crear una factura de mercancía solo para forzar un vínculo.

### Gastos extra sin turno ni factura

Para registrar un gasto que no pertenece a un turno y no tiene factura:

1. Entrar en **Gestión → Gastos corrientes** (`/socio/gastos` o `/admin/gastos`).
2. En **Seguimiento de gastos corrientes**, pulsar **+ Gasto extra**.
3. Seleccionar entidad, fecha, categoría y el justificante **Sin factura /
   justificante** si no existe ningún documento.
4. Indicar acreedor cuando la categoría lo requiera, además del concepto y el
   importe.
5. Pulsar **Guardar gasto extra**.

El gasto se guarda sin turno (`Sin turno`), no crea ni vincula una factura y
queda **Registrado**, sin aprobación previa. Puede pagarse desde **Pagos** con
los permisos y controles de importe, cuenta y periodo correspondientes.

## 10. Estados de vinculación

| Estado | Significado | Acción |
|---|---|---|
| **Sin vincular** | No existe factura operativa asociada | Revisar o dejar pendiente |
| **Sugerencia disponible** | Hay coincidencias posibles | Revisar manualmente |
| **Vinculada** | Captura, factura y albaranes están relacionados | Revisar conformidad |
| **Vinculada con incidencia** | Se vinculó, pero hay diferencias | Resolver alertas |
| **No aplica** | Es gasto o servicio sin albarán | Mantener en gestoría |

## 11. Desvincular

ADMIN y SOCIO pueden desvincular.

1. Abrir la captura vinculada.
2. Pulsar **Desvincular conservando factura**.
3. Escribir el motivo.
4. Confirmar.

Se liberan los albaranes y se elimina el vínculo con la captura, pero la factura
operativa se conserva para auditoría.

Si la factura operativa queda en **Incidencia**, un ADMIN o SOCIO puede abrirla y
pulsar **Resolver incidencia** después de revisar las alertas. Debe indicar el
motivo; la acción no modifica importes ni pagos y queda registrada en auditoría.

## 12. Exportaciones y pagos

- Una factura vinculada aparece una sola vez en la exportación operativa, con
  origen **FACTURA OPERATIVA + GESTORÍA**.
- La exportación específica de gestoría excluye capturas ya vinculadas.
- Las capturas sin factura operativa siguen apareciendo en la exportación de
  gestoría.
- Ni las capturas ni las facturas operativas permiten registrar nuevos pagos.
- Los pagos de facturas anteriores se conservan; el detalle muestra sus datos
  históricos solo para consulta. No hay campos Fecha pago/Importe pagado ni columna
  Pago en el listado. «Forma de pago (documento)» es solo información del original.
- Gastos corrientes mantienen el registro de pagos; anticipos conservan sus controles.
- Vincular no sustituye el adjunto ni el circuito de conformidad.

La exportación operativa incluye estados Conformada, Parcialmente conformada y
Anulada. Una captura vinculada a factura en Borrador o Incidencia queda fuera de
la exportación de capturas y puede quedar fuera de la operativa: revisar antes
de considerar completo el archivo. El rango de exportación de capturas usa su
fecha de creación, no la fecha de factura.

Guardar una factura operativa, subir su adjunto y conformarla son peticiones
separadas. Un error posterior puede dejarla guardada: comprobar el listado antes
de repetir el alta. Registrar un pago de gasto o anticipo en la aplicación no envía una transferencia bancaria.

## 13. Posibles duplicados

Al pulsar **Guardar factura**, Gestoría comprueba si otra persona ya registró
una captura con el mismo NIF y número, aunque se hayan escrito con espacios,
guiones o barras diferentes. También se comprueba al editar.

Si encuentra coincidencias, muestra **«Esta factura puede estar duplicada»**:
**todavía no se ha guardado**. El aviso incluye proveedor, número, fecha,
importe, quién la registró y cuándo.

1. Abrir **Revisar captura existente** en otra pestaña y comparar los documentos.
2. Si es la misma factura, pulsar **Cancelar**; no se crea otra copia.
3. Si son documentos distintos, usar expresamente **He revisado las coincidencias:
   guardar de todos modos**. Solo hacerlo tras comprobarlo; quedará una alerta.
4. Si no está claro, pedir revisión antes de continuar. No borrar, fusionar ni
   reasignar capturas por el mero aviso.

Pulsar Enter o volver a pulsar Guardar no acepta el duplicado. Si se modifican
datos o aparece otra captura mientras se revisa, se comprueba de nuevo.
La comprobación también coordina altas simultáneas de varios socios.

Sin NIF o número no se puede detectar este tipo de duplicado: completar esos
datos siempre que se conozcan. El cotejo no se limita al año, a la entidad ni al
socio; un número reutilizado en otro año también puede requerir revisión.
Fecha e importe ayudan a revisar, pero no son identidad suficiente por sí solos.

El listado muestra **Posible duplicado** en las capturas con esa alerta guardada.
No elimina copias existentes ni revisa automáticamente todo el histórico.
La coincidencia únicamente con una factura operativa mantiene un aviso
informativo: puede corresponder enlazar su captura, no crear otra factura.

## 14. Problemas habituales

### No aparecen productos

El proveedor no tiene productos comprables activos asociados. Solicitar que se
revise el catálogo y la relación proveedor-producto.

### No aparece un albarán

Comprobar proveedor, NIF, fecha y que no esté ya vinculado. También puede
seleccionarse manualmente si se confirma que corresponde.

### El NIF no coincide

No continuar sin comprobar la factura. Si es una excepción real, seleccionar
el proveedor correcto y registrar el motivo solicitado.

### No se puede editar o eliminar un albarán

Está vinculado a una factura operativa. ADMIN o SOCIO debe desvincularlo con un motivo;
la factura se conserva para auditoría.

### Hay una alerta de importes

Comparar la factura original con bases, IVA, retenciones, líneas y transporte.
No ocultar la alerta ni cambiar importes sin justificación.

### Error después de confirmar

No repetir inmediatamente. Volver al listado, buscar la captura o la factura y
comprobar si el vínculo existe. Si persiste, comunicar número de factura,
proveedor, albaranes y mensaje exacto.

## 15. Lista rápida antes de confirmar

### Recepción

- [ ] Proveedor, código de albarán y fecha correctos.
- [ ] Cantidad realmente recibida.
- [ ] Coste unitario sin IVA revisado.
- [ ] Lote y vencimiento anotados cuando proceda.
- [ ] Transporte revisado.

### Factura o captura

- [ ] Número, fecha, NIF y proveedor revisados.
- [ ] Tipo correcto: mercancía o gasto/servicio.
- [ ] Bases, IVA, retenciones y total cuadran.
- [ ] Alertas revisadas.
- [ ] Adjunto disponible cuando corresponda a la conformidad.

### Vinculación

- [ ] Proveedor confirmado.
- [ ] NIF comprobado o excepción justificada.
- [ ] Todos los albaranes pertenecen a la factura.
- [ ] No hay albaranes duplicados ni ya vinculados.
- [ ] Total y transporte revisados.
- [ ] Confirmación manual realizada.
- [ ] La factura queda en borrador o incidencia, no conformada automáticamente.
