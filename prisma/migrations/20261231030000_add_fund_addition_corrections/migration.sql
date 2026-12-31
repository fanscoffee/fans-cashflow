-- Diff Prisma sin conexión. Rectificaciones independientes de los depósitos:
-- no modifica aportaciones, cuentas ni cierres históricos existentes.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE "FundAdditionCorrection" (
  "id" TEXT NOT NULL,
  "fundAdditionId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "previousAmount" DECIMAL(10,2) NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "difference" DECIMAL(10,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "appliedShiftId" TEXT,
  CONSTRAINT "FundAdditionCorrection_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FundAdditionCorrection_revision_check" CHECK ("revision" > 0),
  CONSTRAINT "FundAdditionCorrection_amounts_check" CHECK (
    "previousAmount" > 0 AND "amount" > 0
    AND "difference" = "amount" - "previousAmount" AND "difference" <> 0
  ),
  CONSTRAINT "FundAdditionCorrection_reason_check" CHECK (char_length(btrim("reason")) BETWEEN 3 AND 500)
);

CREATE INDEX "FundAdditionCorrection_appliedShiftId_idx" ON "FundAdditionCorrection"("appliedShiftId");
CREATE INDEX "FundAdditionCorrection_createdById_idx" ON "FundAdditionCorrection"("createdById");
CREATE UNIQUE INDEX "FundAdditionCorrection_fundAdditionId_revision_key" ON "FundAdditionCorrection"("fundAdditionId", "revision");
ALTER TABLE "FundAdditionCorrection" ADD CONSTRAINT "FundAdditionCorrection_fundAdditionId_fkey"
  FOREIGN KEY ("fundAdditionId") REFERENCES "FundAddition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FundAdditionCorrection" ADD CONSTRAINT "FundAdditionCorrection_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FundAdditionCorrection" ADD CONSTRAINT "FundAdditionCorrection_appliedShiftId_fkey"
  FOREIGN KEY ("appliedShiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Auth.js/Prisma servidor: no publicar el historial financiero en la Data API.
ALTER TABLE "FundAdditionCorrection" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "FundAdditionCorrection" FROM PUBLIC;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE "FundAdditionCorrection" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
COMMIT;
