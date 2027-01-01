# Plan incremental y reversible

Cada paso conserva comportamiento con el contrato predeterminado. No hay migración de datos ni retirada de rutas en el piloto.

**Revisión 31-12-2026:** los pasos del piloto describen el plan original. El [estado actual y siguientes entregas](product-roadmap-2026-12-31.md) prioriza el hallazgo de permisos de base, mantiene Encargos como siguiente extracción e incorpora Personal y las decisiones financieras posteriores. No se han ejecutado nuevas extracciones en la auditoría.

| Paso / objetivo | Áreas / dependencias | Riesgos | Verificación y criterio de finalización | Reversión |
|---|---|---|---|---|
| 0. Línea base | docs, schema, handlers, tests; Git limpio | Confundir catálogo documental con módulos extraíbles | Inventario contrastado, acoplamientos/tenant documentados; leer guías Next instaladas | Solo documentación, sin datos |
| 1. Catálogo y capacidades | core genérico + composición cliente; sin tocar reglas existentes | Falsa promesa de multitenancy/bajas legacy | Defaults todos activos; dos clientes aislados en resolver; dependencias/errores; host rechaza bajas no migradas | Retirar nuevas llamadas/config, comportamiento anterior intacto |
| 2. Extraer Cupones | index público, contratos, servicio; adaptador Prisma y fachadas lib | Cambiar JSON, tiempos o atomicidad | Tests actuales y contratos; mismo canje/updateMany, estados y emisión en tx | Restaurar fachadas/rutas originales; mismo esquema |
| 3. Conectar baja completa | cupones APIs/página, AppHeader, campana, encargos GET/PATCH/upcoming/delete | Fugas de códigos, emisión lateral, cascade al borrar pedido | 401 sin sesión, 403 sin capacidad antes de repositorio, roles intactos; ocultación/UI y entrega sin emitir; datos retenidos | Configurar todos activos; revertir composición si hay regresión |
| 4. Demostrar extracción | fixture con memoria + compilación separada + reglas de imports | Confundir mover archivos con independencia | Consumidor solo usa index; sin Next/Prisma/aliases; ciclo emitir/compartir/validar/canjear | Quitar fixture/reglas, no datos |
| 5. Encargos siguiente | API pública de agenda, retirar includes directos de Coupon hacia una proyección anfitriona | Transacción de entrega, formatos/privacidad | Tests de contrato/permisos, consulta sin cupones y entrega atómica; cero imports internos | Fachada de compatibilidad y repositorio anterior |
| 6. Catálogo y recepciones | separar código/precios/proveedor y lectura pública; depende 5 solo como experiencia | Excepciones nominales, límites/paginación y líneas genéricas | Tests de precios/códigos/revisión; API y datos iguales; configurar reglas específicas | Revertir fuentes, no renombrar tablas inicialmente |
| 7. Conteos/producción | contratos de catálogo y contexto caja; preservar ledger/versiones | Doble publicación, pérdida de snapshots, negativos | Ensayos transaccionales PostgreSQL aislado, reversas/tolerancias/turno | Mantener esquema; restaurar adaptador/servicio en límites |
| 8. Facturas/gestoría/pagos | separar lectores pagables y autorización; puentes en anfitrión | Segregación, periodos, fondos e historial | Contratos financieros y concurrencia real antes de bajas independientes | Desactivar rollout, conservar estructura SQL antigua; sin borrar aplicaciones |
| 9. Paquetes y/o multitenancy solo si se decide | consumidor real y estrategia de datos aprobada | Publicación prematura o mezcla de datos de clientes | Segundo consumidor, compatibilidad y aislamiento demostrados | No publicar/migrar hasta superar criterios |

## Selección del piloto

**Cupones** tiene valor reconocible (incentivo tras entrega), una entidad propia y cuatro endpoints, con emisión adicional desde encargos. No toca importes de caja, libro de producción o pagos. Es suficientemente completo para comprobar estado, permisos, derechos, adaptador, transacción y UI.

No se elige una utilidad matemática, un componente visual o un CRUD artificial. Tampoco se promete extraer su UI entera ni el modelo SQL de Fans: se extrae el servicio de negocio completo con puertos que el anfitrión implementa.

## Condiciones para implementar ahora

Sin cambios destructivos, contratos actuales por defecto, sin precios ni política de planes y sin multitenancy. Es una base técnica; solo la instalación actual usa la concesión predeterminada. Los escenarios de baja son explícitos y no se activan para el cliente actual.

## Rollback operativo

Antes de una baja real, probar contrato sin módulo en entorno de ensayo y revisar cupones pendientes. Para reactivar, restaurar la concesión/desplegar; las fechas no cambian. Para deshacer el piloto, restaurar los archivos de código desde una revisión conocida con procedimiento revisado, sin reset destructivo del árbol ni cambios SQL. No hay compensaciones contables necesarias porque no se migra dato.
