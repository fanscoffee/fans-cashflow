-- FUENTE ENSAYADA: copia exacta de 20270101000000_retire_payment_approval/migration.sql.
-- Ejecutar solo tras cerrar las condiciones operativas y autorizar la retirada del destino.
-- La sesión debe habilitar fans.retire_payment_approval tras verificar destino,
-- versión desplegada, consumidores y recuperación. Esta marca no sustituye esas comprobaciones.
-- READ COMMITTED evita reutilizar un snapshot anterior al bloqueo si la sesión
-- tiene por defecto REPEATABLE READ; las comprobaciones ven lo confirmado al obtenerlo.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
SET LOCAL row_security = off;

DO $approval_gate$
BEGIN
  IF current_setting('fans.retire_payment_approval', true) IS DISTINCT FROM 'approved-after-a2' THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_RETIREMENT_NOT_APPROVED';
  END IF;
END
$approval_gate$;

-- Sin IF EXISTS: un estado distinto del esperado requiere revisión, no un éxito silencioso.
-- El bloqueo precede a la comprobación de filas e impide nuevas escrituras durante el DROP.
LOCK TABLE ONLY public."PaymentApproval" IN ACCESS EXCLUSIVE MODE;

DO $approval_checks$
DECLARE
  target_oid oid := 'public."PaymentApproval"'::regclass;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = target_oid AND relkind = 'r' AND NOT relispartition
  ) OR EXISTS (
    SELECT 1 FROM pg_inherits WHERE inhparent = target_oid OR inhrelid = target_oid
  ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_TABLE_KIND';
  END IF;

  -- row_security=off provoca error si el rol no puede contar todas las filas;
  -- no desactiva RLS ni convierte una vista filtrada en prueba de vaciedad.
  IF EXISTS (SELECT 1 FROM public."PaymentApproval") THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_NOT_EMPTY';
  END IF;

  IF (SELECT array_agg(attname::text ORDER BY attnum)
      FROM pg_attribute WHERE attrelid = target_oid AND attnum > 0 AND NOT attisdropped)
      IS DISTINCT FROM ARRAY['id', 'paymentId', 'userId', 'type', 'reason', 'createdAt']::text[]
     OR (SELECT array_agg(format_type(atttypid, atttypmod) ORDER BY attnum)
         FROM pg_attribute WHERE attrelid = target_oid AND attnum > 0 AND NOT attisdropped)
      IS DISTINCT FROM ARRAY['text', 'text', 'text', 'text', 'text', 'timestamp(3) without time zone']::text[]
     OR EXISTS (
       SELECT 1 FROM pg_attribute WHERE attrelid = target_oid AND attnum > 0 AND NOT attisdropped AND NOT attnotnull
     ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_COLUMNS';
  END IF;

  IF (SELECT count(*) FROM pg_attrdef WHERE adrelid = target_oid) <> 1
     OR NOT EXISTS (
       SELECT 1 FROM pg_attrdef
       WHERE adrelid = target_oid AND adnum = 6 AND pg_get_expr(adbin, adrelid) = 'CURRENT_TIMESTAMP'
     ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_DEFAULTS';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = target_oid AND NOT tgisinternal)
     OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = target_oid)
     OR EXISTS (SELECT 1 FROM pg_rewrite WHERE ev_class = target_oid)
     OR EXISTS (
       SELECT 1 FROM pg_publication_tables WHERE schemaname = 'public' AND tablename = 'PaymentApproval'
     ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_BEHAVIOR';
  END IF;

  -- Estos objetos propios se borrarían automáticamente incluso con RESTRICT:
  -- detenerse si alguien amplió el contrato auditado con índices o constraints.
  IF (SELECT array_agg(conname::text ORDER BY conname) FROM pg_constraint WHERE conrelid = target_oid)
      IS DISTINCT FROM ARRAY['PaymentApproval_paymentId_fkey', 'PaymentApproval_pkey', 'PaymentApproval_userId_fkey']::text[]
     OR (SELECT array_agg(c.relname::text ORDER BY c.relname)
         FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE i.indrelid = target_oid)
      IS DISTINCT FROM ARRAY['PaymentApproval_paymentId_type_idx', 'PaymentApproval_pkey']::text[] THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_CONSTRAINTS_OR_INDEXES';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = target_oid AND conname = 'PaymentApproval_pkey'
      AND contype = 'p' AND conkey = ARRAY[1]::smallint[]
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = target_oid AND conname = 'PaymentApproval_paymentId_fkey'
      AND contype = 'f' AND conkey = ARRAY[2]::smallint[] AND confrelid = 'public."Payment"'::regclass
      AND confkey = ARRAY[1]::smallint[] AND confdeltype = 'c' AND confupdtype = 'c' AND convalidated
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = target_oid AND conname = 'PaymentApproval_userId_fkey'
      AND contype = 'f' AND conkey = ARRAY[3]::smallint[] AND confrelid = 'public."User"'::regclass
      AND confkey = ARRAY[1]::smallint[] AND confdeltype = 'r' AND confupdtype = 'c' AND convalidated
  ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_FOREIGN_KEYS';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_am a ON a.oid = c.relam
    WHERE i.indrelid = target_oid AND c.relname = 'PaymentApproval_pkey'
      AND i.indisprimary AND i.indisunique AND i.indisvalid AND i.indisready
      AND i.indkey::text = '1' AND i.indnkeyatts = 1 AND i.indnatts = 1
      AND i.indexprs IS NULL AND i.indpred IS NULL AND a.amname = 'btree'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_am a ON a.oid = c.relam
    WHERE i.indrelid = target_oid AND c.relname = 'PaymentApproval_paymentId_type_idx'
      AND NOT i.indisprimary AND NOT i.indisunique AND i.indisvalid AND i.indisready
      AND i.indkey::text = '2 4' AND i.indnkeyatts = 2 AND i.indnatts = 2
      AND i.indexprs IS NULL AND i.indpred IS NULL AND a.amname = 'btree'
  ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_UNEXPECTED_INDEX_DEFINITION';
  END IF;

  -- pg_depend no registra todos los usos en cuerpos SQL/PLpgSQL.
  -- Búsqueda conservadora adicional, sin devolver cuerpos ni datos.
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
      AND (p.prosrc ~* 'PaymentApproval|AprobacionPago' OR p.proname ~* 'PaymentApproval|AprobacionPago')
  ) THEN
    RAISE EXCEPTION 'PAYMENT_APPROVAL_ROUTINE_REFERENCE';
  END IF;
END
$approval_checks$;

-- Las dependencias externas registradas (vistas, FKs, tipos usados por otras funciones...)
-- deben provocar error y rollback, no eliminarse en cascada.
DROP TABLE public."PaymentApproval" RESTRICT;
COMMIT;
