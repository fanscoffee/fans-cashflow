-- Diff de datamodels Prisma, sin conexión de base; orden revisado para
-- conservar semanas, IDs, revisiones y bloques existentes como Cafetería.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TYPE "EmployeeTeam" AS ENUM ('COFFEE_SHOP', 'BAKERY');
ALTER TABLE "EmployeeScheduleWeek"
    ADD COLUMN "team" "EmployeeTeam" NOT NULL DEFAULT 'COFFEE_SHOP';
CREATE UNIQUE INDEX "EmployeeScheduleWeek_team_startsOn_key"
    ON "EmployeeScheduleWeek"("team", "startsOn");
DROP INDEX "EmployeeScheduleWeek_startsOn_key";

-- Se conservan RLS, restricciones, claves foráneas y permisos servidor.
-- No se crean políticas ni grants cliente y no se modifica información laboral.
COMMIT;
