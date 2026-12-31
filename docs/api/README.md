# Catálogo API

**100 archivos `route.ts`**, incluidos parámetros dinámicos. No confundir número de archivos con número de operaciones HTTP. Cada fila de los documentos siguientes corresponde a un archivo; la columna fuente enlaza su implementación.

| Grupo | Archivos | Contratos |
|---|---:|---|
| [Acceso y usuarios](access.md) | 9 | Auth.js, passkeys, administración |
| [Turnos, fondo y efectivo](shifts.md) | 9 | Apertura/cierre, gastos por turno, aportaciones y rectificaciones |
| [Encargos y cupones](orders-coupons.md) | 7 | CRUD, toggles, compartir/validar/canjear |
| [Catálogo, recepciones y conteos](inventory.md) | 19 | Maestros, asociaciones, recepciones/revisión, físico |
| [Recetas y operaciones](production.md) | 13 | Versiones, existencias, producción/merma/reversa |
| [Facturas y gestoría](accounting.md) | 14 | Facturas operativas, capturas, vínculos y proveedores contables |
| [Pagos y control](payments.md) | 24 | Gastos, autorizaciones, cuentas, adjuntos, ejecución y conciliación |
| [Perfiles laborales](employee-profile.md) | 5 | Perfil propio, calendario semanal publicado, jornadas, vacaciones y nóminas privadas |
| **Total** | **100** | Dashboard y exportaciones están repartidos con sus dominios |

## Convenciones

- Prefijo `/api` completo en cada fila; `[id]` y otros parámetros se obtienen mediante `await context.params`. No existen páginas UI dinámicas equivalentes.
- **S** = sesión (`withAuth`, 401 sin user.id); **G** = ADMIN/PARTNER; **A** = ADMIN. Controles por función de pago se expresan como REGISTER/REQUEST/AUTHORIZE/EXECUTE/RECONCILE/ADMINISTER.
- Los permisos se evalúan en servidor. Proxy solo cubre pantallas; no hay autorización universal por estar bajo un prefijo.
- JSON salvo multipart adjuntos y XLSX de exportación. Éxito normalmente 200, alta 201; no asumir formato de lista uniforme (algunas devuelven array, otras objeto paginado y aliases legacy).
- Zod y reglas: 400 inválido, 403 permiso, 404 recurso, 409 conflicto; hay diferencias por handler. [payments-http.ts](../../src/lib/payments-http.ts) normaliza errores de pagos; otros handlers no son uniformes.
- GET sugerencias contables puede escribir. No ejecutar endpoints durante una investigación sin evaluar sus efectos.
- No es una especificación OpenAPI ni una API pública estable. Campos completos, nullabilidad y aliases: esquema Zod de la ruta/librería enlazada; resumen de invariantes en [reglas](../business-rules.md).

Los recuentos se contrastan por archivo, no por las etiquetas de grupo. [Índice general](../README.md).
