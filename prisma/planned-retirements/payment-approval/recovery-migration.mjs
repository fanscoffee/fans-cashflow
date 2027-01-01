/**
 * Convierte una copia schema-only de esta tabla en una migración compensatoria.
 * La copia debe obtenerse y revisarse en el destino real antes del borrado autorizado.
 * @param {string} dump
 */
export function recoveryMigration(dump) {
  const tables = [...dump.matchAll(/^\s*CREATE TABLE ([^\n(]+)\s*\(/gm)].map(match => match[1].trim())
  if (tables.length !== 1 || tables[0] !== 'public."PaymentApproval"' ||
      /^\s*(?:COPY|INSERT|UPDATE|DELETE|TRUNCATE|DROP)\b/im.test(dump)) {
    throw new Error("Se exige una copia schema-only exclusivamente de PaymentApproval")
  }
  let sql = dump.replace(/^\\(?:un)?restrict[^\n]*$/gm, "")
  if (/^\\/m.test(sql)) throw new Error("La copia contiene instrucciones psql no admitidas")
  // pg_dump usa SET de sesión y search_path vacío. Deben ser locales a la
  // transacción para que Prisma pueda registrar la migración después del COMMIT.
  sql = sql
    .replace(/^SET (?:statement_timeout|lock_timeout|transaction_timeout) = [^;]+;\r?\n/gm, "")
    .replace(/^SET (?!LOCAL )/gm, "SET LOCAL ")
    .replace("SELECT pg_catalog.set_config('search_path', '', false);", "SELECT pg_catalog.set_config('search_path', '', true);")
  if (/set_config\([^;]*,\s*false\s*\)/i.test(sql)) throw new Error("La copia altera configuración fuera de la transacción")
  return `BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
DO $recovery_gate$
BEGIN
  IF current_setting('fans.restore_payment_approval', true) IS DISTINCT FROM 'approved-recovery' THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_RECOVERY_NOT_APPROVED';
  END IF;
  IF to_regclass('public."PaymentApproval"') IS NOT NULL THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_ALREADY_EXISTS';
  END IF;
END
$recovery_gate$;
${sql}
COMMIT;
`
}
