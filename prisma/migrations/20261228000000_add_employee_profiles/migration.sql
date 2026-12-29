-- Generated from the Prisma datamodel diff (no database connection).
-- Apply all new tables/permissions atomically and fail rather than holding
-- locks on the existing user table for an unbounded interval.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE "EmployeeProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployeeProfile_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmployeeDay" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "schedule" TEXT NOT NULL DEFAULT '',
    "worked" BOOLEAN NOT NULL DEFAULT false,
    "holiday" BOOLEAN NOT NULL DEFAULT false,
    "holidayName" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployeeDay_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmployeeVacation" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployeeVacation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeVacation_dates_check" CHECK ("endsOn" >= "startsOn")
);
CREATE TABLE "EmployeePayslip" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployeePayslip_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeePayslip_period_check" CHECK ("year" BETWEEN 1900 AND 2199 AND "month" BETWEEN 1 AND 12),
    CONSTRAINT "EmployeePayslip_size_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 6291456)
);
CREATE UNIQUE INDEX "EmployeeProfile_userId_key" ON "EmployeeProfile"("userId");
CREATE UNIQUE INDEX "EmployeeDay_profileId_date_key" ON "EmployeeDay"("profileId", "date");
CREATE INDEX "EmployeeVacation_profileId_startsOn_endsOn_idx" ON "EmployeeVacation"("profileId", "startsOn", "endsOn");
CREATE UNIQUE INDEX "EmployeePayslip_storageKey_key" ON "EmployeePayslip"("storageKey");
CREATE INDEX "EmployeePayslip_profileId_year_month_idx" ON "EmployeePayslip"("profileId", "year", "month");
ALTER TABLE "EmployeeProfile" ADD CONSTRAINT "EmployeeProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeDay" ADD CONSTRAINT "EmployeeDay_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "EmployeeProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeVacation" ADD CONSTRAINT "EmployeeVacation_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "EmployeeProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeePayslip" ADD CONSTRAINT "EmployeePayslip_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "EmployeeProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeePayslip" ADD CONSTRAINT "EmployeePayslip_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Auth.js owns the application identity; these tables are NOT a Supabase
-- Data API. No auth.uid() policy: application users do not have Supabase JWTs.
ALTER TABLE "EmployeeProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeDay" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeVacation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeePayslip" ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE "EmployeeProfile", "EmployeeDay", "EmployeeVacation", "EmployeePayslip" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
COMMIT;
