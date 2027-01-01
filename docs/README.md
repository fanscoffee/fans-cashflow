# Fans CashFlow — documentación del repositorio

Contexto técnico en español para mantener y ampliar el proyecto. **Fuente de verdad: implementación y migraciones, no los nombres de las pantallas.** Revisión y límites: [maintenance.md](maintenance.md).

## Lectura recomendada

1. [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md): contexto inicial, invariantes y puntos de entrada.
2. [LLM_GUIDE.md](LLM_GUIDE.md): decisiones actuales, separación financiera, mapa de archivos y continuidad segura.
3. [Arquitectura](architecture.md), [reglas de negocio](business-rules.md) y [modelo de datos](data-model.md).
4. La [página](pages/README.md), el [componente](components/README.md) y el [flujo](flows/README.md) del cambio.
5. [Configuración](configuration.md), [desarrollo](development.md), [pruebas](testing.md) y [mantenimiento](maintenance.md).

**Estado a 29-12-2026:** Perfil laboral y Equipo implementados; migración aplicada y bucket privado PDF/6 MiB creado/verificado en el proyecto configurado, con clave servidor disponible localmente; sin pruebas con nóminas reales. [Decisiones y puesta en marcha](flows/employee-profile.md). Gastos está separado de Facturas; Pagos conserva autorización/ejecución. Gestoría coordina proveedor/albaranes y avisa de duplicados antes de guardar. Solo Cupones es piloto comercial desactivable. El [contexto](PROJECT_CONTEXT.md) resume las fronteras; la revisión inicial se conserva como histórica.

Calendario semanal añadido localmente: gestores planifican todo el equipo y publican; empleados consultan solo sus bloques. Confirmación explícita de festivos trabajados. Migración semanal aplicada/verificada con autorización; despliegue de código pendiente. Estado y evidencia en [mantenimiento](maintenance.md).

**30-12-2026, seguridad por fases:** Auth.js y repositorio público conservados; dependencias corregidas, política de alta/reset, sesiones acotadas y auditoría de descargas (`8907bb2`). Decisión posterior: **solo Supabase**, sin proveedores nuevos. Redis retirado; contador PostgreSQL y vinculación de passkeys con navegador **sin activar**. Migración aislada **aplicada/verificada por petición expresa en la base configurada**, 44 al día. RRHH nominativo, MFA y recuperación pendientes; no se retiran accesos hasta confirmar responsables. Push y despliegue no realizados en esta entrega. [Plan, activación y límites](security-hardening.md).

## Índice

**01-01-2027, cambio local:** Pagos operativo retirado por petición del usuario: gasto anotado ya pagado, sin segunda ejecución. Sin menú/panel/capability, redirecciones a Gastos, POST pagos/servicio 410 y sin gastos derivados como pendientes. Gastos/Facturas/servicios compartidos e históricos conservados, sin nuevas migraciones ni consultas remotas. [Alcance](flows/payments.md#retirada-del-módulo-operativo-de-pagos) y [verificación](testing.md#retirada-del-módulo-operativo-de-pagos).

**31-12-2026, Obrador (código local):** perfil completo, consulta propia en `/obrador/perfil` y selector Cafetería/Obrador en Equipo, con semanas/festivos/revisiones/publicaciones independientes y franja compartida 06:30–21:30. Nueva migración **aplicada y verificada por autorización posterior**, 45 al día, conserva semanas anteriores como Cafetería; código pendiente de commit/push y despliegue coordinado. [Flujo](flows/employee-profile.md#ampliación-a-obrador-31-12-2026-aplicada).

**31-12-2026, cambio local posterior:** registro de pagos de facturas retirado por petición expresa, no su conformidad ni sus documentos. Bloqueo UI/API, historial conservado, sin migración ni despliegue en esta entrega. Gastos/anticipos mantienen sus circuitos. [Alcance y compatibilidad](flows/payments.md#pagos-de-facturas-retirados).

**Validación documental desde detalle (31-12-2026, código local):** botón «Validar factura» también para vinculadas, adjunto/revisión/confirmación y permisos; usuario/fecha/auditoría reales, sin editar totales ni crear pagos. Conflicto de versión obliga recargar. Sin migración, datos reales ni despliegue. [Flujo](flows/invoices.md#validar-desde-el-detalle-sin-editar-la-factura).

| Documento | Contenido |
|---|---|
| [Contexto para LLM](PROJECT_CONTEXT.md) | Producto, stack, estructura, precauciones |
| [Guía de continuidad para LLM](LLM_GUIDE.md) | Decisiones, responsabilidades de pantallas, archivos/pruebas por tarea y límites de verificación |
| [Arquitectura](architecture.md) | Cliente/servidor, servicios, hooks, persistencia y errores |
| [Reglas de negocio](business-rules.md) | Cálculos, estados, permisos y validaciones |
| [Modelo de datos](data-model.md) | 66 modelos, relaciones, restricciones SQL y almacenamiento; rectificaciones del fondo aplicadas/verificadas con autorización, contador migrado pero backend apagado |
| [Integraciones](integrations.md) | Auth.js, WebAuthn, Supabase Storage, OCR, WhatsApp y exportaciones |
| [Configuración](configuration.md) | Variables —solo nombres y finalidad—, dependencias y políticas |
| [Refuerzo de seguridad](security-hardening.md) | Solo Supabase, activación por fases de RRHH/PostgreSQL/passkeys, MFA pendiente y checklist organizativa |
| [Desarrollo](development.md) | Comandos reales y operaciones peligrosas |
| [Pruebas](testing.md) | Inventario, alcance observado y resultado de verificación |
| [Glosario](glossary.md) | Vocabulario y equivalencias de identificadores |
| [Mantenimiento](maintenance.md) | Revisión, cobertura contrastada, inconsistencias y actualización |
| [Páginas](pages/README.md) | Las 25 páginas, layouts y archivos especiales; índice de cada ficha |
| [Componentes](components/README.md) | 72 componentes fuera de páginas/layouts, incluidos auxiliares; índice de cada ficha |
| [Flujos](flows/README.md) | Procesos transversales con handlers, datos y efectos |
| [API](api/README.md) | Las 98 rutas HTTP, incluidas las dinámicas, agrupadas por dominio |
| [Perfil laboral y equipo](flows/employee-profile.md) | Decisiones, devengo de vacaciones, nóminas privadas y activación pendiente |
| [Manual operativo conservado y corregido](manual-usuario-recepciones-facturas.md) | Recepciones, facturas, capturas y vinculación para usuarios |
| [Producto modular](modularization/README.md) | Diagnóstico, catálogo, capacidades por cliente, migración y piloto extraíble de cupones |
| [Auditoría de tablas y producto, 31-12-2026](audits/database-and-product-2026-12-31.md) | Catálogo Supabase contrastado con código, permisos y decisiones de conservación |
| [Inventario exhaustivo de tablas](audits/table-inventory-2026-12-31.md) | 66 modelos, uso directo/relacional/reservas y objetos gestionados de Supabase |
| [Revisión de retirada de tablas prioritarias](audits/priority-table-retirement-2026-12-31.md) | Recuentos exactos, historial y dependencias de contratos, aprobaciones y parámetros; sin borrar |
| [Retirada gradual: fases y puntos de parada](audits/table-retirement-rollout-2027-01-01.md) | PaymentApproval retirada/verificada, 48 completas; intento revertido conservado y otras candidatas intactas |
| [Hoja de ruta de producto actualizada](modularization/product-roadmap-2026-12-31.md) | Propiedad de datos, Encargos/Personal siguientes y condiciones por incremento |

## Cómo encontrar un comportamiento

- **URL de pantalla**: buscarla en [pages/README.md](pages/README.md). Inventario, recetas y formularios son vistas internas, no rutas adicionales.
- **Nombre de componente/archivo**: buscarlo en [components/README.md](components/README.md). Los auxiliares tienen sección individual en la ficha de su módulo.
- **Botón o formulario**: consultar «Acciones» en su componente o página. Las llamadas hasta base de datos se desarrollan en el flujo enlazado y el [catálogo API](api/README.md).
- **Endpoint o parámetro dinámico**: buscar la URL completa en [api/README.md](api/README.md) y seguir al grupo correspondiente.
- **Modelo/cálculo**: [data-model.md](data-model.md) y [business-rules.md](business-rules.md), con referencias a símbolos y fuentes.

## Convenciones de evidencia

**Confirmado** significa comprobado por lectura de código/configuración o por prueba local indicada; no implica verificación en producción. **Inferencia** se identifica explícitamente. **Pendiente** indica una limitación no resuelta de forma segura. Los documentos no contienen registros de usuarios, credenciales ni valores de `.env`.

Los enlaces a fuentes se resuelven desde cada documento. Las rutas de código y nombres de símbolos permiten localizar el comportamiento aunque cambien los números de línea. Dependencias, cliente Prisma generado, `.next`, coberturas y otros artefactos no forman parte del inventario propio.
