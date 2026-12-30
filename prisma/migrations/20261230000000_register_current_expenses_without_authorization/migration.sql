-- Estado propio para gastos corrientes sin circuito de autorización.
-- Los estados anteriores se conservan por historial y por su uso en anticipos.
-- No se reescriben gastos, aprobaciones ni rechazos históricos.
ALTER TYPE "CurrentExpenseStatus" ADD VALUE 'REGISTRADO';
