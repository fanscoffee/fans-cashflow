# Consumidor mínimo independiente de Cupones

Este ejemplo usa la API pública de `src/modules/coupons`, un reloj fijo y un repositorio de memoria. No utiliza Next.js, Prisma, Auth.js, variables de entorno ni datos reales.

`runCouponScenario()` demuestra emisión, activación, validación y un único ganador entre dos canjes. La memoria solo simula la persistencia para demostrar el contrato; un adaptador real debe garantizar atomicidad y unicidad.

Instrucciones para compilar y ejecutar fuera del árbol de la aplicación: [guía de extracción](../../docs/modularization/extracting-coupons.md).
