# `/socio/pagos`

Fuente: [`socio/pagos/page.tsx`](../../src/app/(dashboard)/socio/pagos/page.tsx). **Entrada retirada**: servidor, `redirect("/socio/gastos")`, sin panel ni carga de pagos.

Por decisión del 01-01-2027 no hay segundo registro de pago para gastos ya pagados. Sin entrada Pagos en Gestión móvil/escritorio ni capability comercial payments. POST pagos/servicio dan 410 autenticado y los listados pagables quedan vacíos, sin consultar gastos como deuda. Históricos, mantenimiento autorizado y servicios compartidos de Gastos corrientes/Facturas se conservan.

Sin cambios de datos/esquema/permisos remotos. El proxy sigue protegiendo los prefijos; redirección no concede acceso a gastos. [Flujo](../flows/payments.md).
