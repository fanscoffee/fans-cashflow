-- Generado con prisma migrate diff entre datamodels, sin conexión de base.
-- Publicación semanal separada de asistencia y saldos laborales.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE "EmployeeScheduleWeek" (
    "id" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "holidayDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployeeScheduleWeek_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeScheduleWeek_monday_check" CHECK (EXTRACT(ISODOW FROM "startsOn") = 1),
    CONSTRAINT "EmployeeScheduleWeek_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "EmployeeScheduleWeek_holidays_check" CHECK (cardinality("holidayDates") <= 7)
);

CREATE TABLE "EmployeeScheduleBlock" (
    "id" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startsAt" INTEGER NOT NULL,
    "endsAt" INTEGER NOT NULL,
    CONSTRAINT "EmployeeScheduleBlock_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeScheduleBlock_times_check" CHECK ("startsAt" >= 0 AND "startsAt" < "endsAt" AND "endsAt" <= 1440)
);
CREATE UNIQUE INDEX "EmployeeScheduleWeek_startsOn_key" ON "EmployeeScheduleWeek"("startsOn");
CREATE INDEX "EmployeeScheduleBlock_profileId_date_idx" ON "EmployeeScheduleBlock"("profileId", "date");
CREATE UNIQUE INDEX "EmployeeScheduleBlock_weekId_profileId_date_startsAt_key" ON "EmployeeScheduleBlock"("weekId", "profileId", "date", "startsAt");
ALTER TABLE "EmployeeScheduleBlock" ADD CONSTRAINT "EmployeeScheduleBlock_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "EmployeeScheduleWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeScheduleBlock" ADD CONSTRAINT "EmployeeScheduleBlock_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "EmployeeProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Identidad Auth.js: acceso exclusivamente servidor, no Supabase Auth/Data API.
ALTER TABLE "EmployeeScheduleWeek" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeScheduleBlock" ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE "EmployeeScheduleWeek", "EmployeeScheduleBlock" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
COMMIT;
