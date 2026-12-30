-- Generado con prisma migrate diff entre datamodels, sin conexión de base.
-- Preparado, no aplicado: activar solo tras verificación y autorización.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public."AuthenticationRateLimit" (
    "keyHash" VARCHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AuthenticationRateLimit_pkey" PRIMARY KEY ("keyHash"),
    CONSTRAINT "AuthenticationRateLimit_keyHash_check" CHECK ("keyHash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "AuthenticationRateLimit_attempts_check" CHECK ("attempts" > 0 AND "attempts" <= 1001)
);

CREATE INDEX "AuthenticationRateLimit_expiresAt_idx" ON public."AuthenticationRateLimit"("expiresAt");

-- Identidad Auth.js: acceso exclusivamente servidor, no Supabase Auth/Data API.
ALTER TABLE public."AuthenticationRateLimit" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."AuthenticationRateLimit" FROM PUBLIC;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public."AuthenticationRateLimit" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
COMMIT;
