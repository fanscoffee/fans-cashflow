BEGIN;

ALTER TABLE "Receipt"
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "reviewedById" TEXT;

CREATE INDEX "Receipt_reviewedAt_receivedAt_idx" ON "Receipt"("reviewedAt", "receivedAt");

ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reception reviews are managed by the application's authenticated server routes.
ALTER TABLE "Receipt" ENABLE ROW LEVEL SECURITY;

COMMIT;
