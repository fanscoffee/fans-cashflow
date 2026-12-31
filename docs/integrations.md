# Integraciones y límites externos

## Auth.js y WebAuthn

[auth.ts](../src/lib/auth.ts) usa credenciales y sesiones JWT; las cuentas viven en Prisma. No confundir con Supabase Auth. Cookies/sesión las maneja Auth.js; el proxy protege pantallas y cada handler protege operaciones.

Login por contraseña llama `signIn("credentials", ...)`. `/login` también usa SimpleWebAuthn navegador: opciones → credencial autenticada → verificación → token/challenge de inicio de sesión → Auth.js. Challenges de un solo uso, vigencia de 5 minutos, origen/RP derivados de NEXTAUTH_URL. Registrar y borrar passkeys exige sesión y propiedad. Se comprueba `authVersion` para invalidar accesos revocados. Detalle: [acceso](flows/access.md).

`trustHost: true` mencionado en el README raíz **no aparece** en la configuración leída; no darlo por aplicado.

## PostgreSQL y Prisma

[prisma.ts](../src/lib/prisma.ts): `PrismaPg`, conexión DATABASE_URL y singleton en desarrollo; extensión de normalización textual. No hay acceso directo de componentes al cliente Prisma. El SQL utiliza locks/advisory locks y constraints PostgreSQL, por lo que cambiar de motor no es sustitución transparente.

Las operaciones de investigación se limitaron a archivos; no se inspeccionó la base remota.

## Supabase Storage

[payments-storage.ts](../src/lib/payments-storage.ts) crea cliente servidor sin persistir/refrescar sesión usando service role. Bucket: `payment-documents`, previsto privado.

- POST `/api/pagos/adjuntos`: multipart, factura autorizada y archivo; valida MIME/tamaño antes de subir, inserta metadatos y compensa el archivo si falla la inserción.
- GET `/api/pagos/adjuntos/[id]`: función REGISTER sobre entidad de factura; devuelve URL firmada de **300 segundos**, no contenido público.
- Borrar factura elimina metadata por cascada y solicita borrado de archivos después del commit; error puede dejar residuo.
- Falta configuración → 503; fallo externo → error 502 o mensaje del handler.

Validación documental desde detalle reutiliza este POST para el original que falte, también con captura vinculada. Subir y validar son acciones separadas; no se añade proveedor, bucket, clave cliente ni permisos nuevos. Se mantienen REGISTER, firma MIME real, tamaño y compensación. Las nuevas pruebas multipart se ejecutan en entorno Node con Storage/Prisma simulados; no verifican subida ni privacidad del bucket remoto.

Los helpers de [`src/utils/supabase`](../src/utils/supabase) preparan clientes browser/SSR y actualización de cookies, pero **no se observaron imports consumidores en src**. Su archivo `middleware.ts` no es el proxy Next activo. No atribuirles sesión real de aplicación.

Pendiente sin acceso remoto: existencia/privacidad del bucket, políticas Storage/Data API y privilegios PostgreSQL. Revisión preventiva: no exponer service role, no asumir RLS suficiente por existir un helper, y no confundir IDs Auth.js con Supabase Auth.

### Nóminas de empleados

[employee-storage.ts](../src/lib/employee-storage.ts) reutiliza únicamente la configuración servidor, con depósito independiente **employee-documents**. Comprueba privacidad del bucket; el PDF se descarga a través de API con sesión/propiedad, como adjunto y sin caché, no con URL pública o firmada. Solo ADMIN/PARTNER publican/retiran. No comparte permisos de facturas ni funciones de pagos. La retirada retiene el archivo privado para histórico; no hay política de retención automática.

Se revisaron changelog y documentación Storage vigente. Tras la migración, el 29-12-2026 se diagnosticó `Bucket not found` con la clave ya configurada y se creó `employee-documents` mediante el SDK, con autorización. Metadatos de SDK/catálogo: privado, PDF/6291456 bytes; `storage.objects` con RLS activo y cero políticas. No se abrieron/subieron archivos ni se verificó un flujo HTTP de nóminas. Revisar nuevamente las políticas si cambia la configuración. [Flujo y puesta en marcha](flows/employee-profile.md).

## OCR y PDF: procesamiento local

Fuente: [document-ocr.ts](../src/lib/document-ocr.ts), [invoice-ocr.ts](../src/lib/invoice-ocr.ts), [delivery-note-ocr.ts](../src/lib/delivery-note-ocr.ts), [shift-close-ticket.ts](../src/lib/shift-close-ticket.ts).

1. Imagen o PDF seleccionado localmente; PDF.js intenta texto embebido o renderiza páginas.
2. Tesseract usa workers/modelos locales; se muestran progreso/errores y se terminan workers.
3. Parsers heurísticos proponen número, emisor, fechas, líneas, bases/cuotas y totales.
4. Usuario corrige y confirma; **OCR no sustituye validación fiscal**.

Ticket de turno usa lecturas general, recorte inferior y recorte fiscal con fallback si no puede crear canvas. Factura/albarán usan estrategias propias; no asumir soporte PDF en el input de ticket, que espera imagen.

Persistencia: datos confirmados; captura contable también `ocrText`. Original solo se sube si se adjunta explícitamente a factura operativa. No hay servicio de visión remoto ni subida automática por OCR.

## Compartir cupones

[CouponShareButton](components/coupon-share-button.md):

- `navigator.share`: marca compartido después de resolver; cancelar no activa.
- Portapapeles: copia mensaje y pide confirmación manual para marcar.
- WhatsApp: abre `https://api.whatsapp.com/send` con texto/teléfono y marca compartido al abrir; **no verifica entrega ni envío**.

POST compartir activa vigencia de 15 días. No hay token Meta, webhook, cron ni job de reintentos activo observado. Pese a su nombre, [GUIA_META_WHATSAPP.md](../GUIA_META_WHATSAPP.md) documenta actualmente el flujo **manual**, coincide con este comportamiento y se conserva como guía útil; no es una integración Meta.

## Archivos de exportación

[csv.ts](../src/lib/csv.ts) genera descarga navegador; [accounting-export.ts](../src/lib/accounting-export.ts) genera XLSX servidor con `write-excel-file`. No envía a gestoría ni a un ERP. Filtros, exclusiones y riesgos de doble lectura en [exports](flows/exports.md).

Volver: [índice](README.md).
