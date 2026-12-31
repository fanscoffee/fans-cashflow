-- Diff de datamodels sin conexión; [] mantiene el equipo anterior derivado del rol.
-- No clasifica personas por nombre ni modifica roles, horarios o perfiles existentes.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE "EmployeeProfile"
  ADD COLUMN "teams" "EmployeeTeam"[] NOT NULL DEFAULT ARRAY[]::"EmployeeTeam"[],
  ADD CONSTRAINT "EmployeeProfile_teams_check" CHECK (
    cardinality("teams") <= 2
    AND array_position("teams", NULL) IS NULL
    AND (cardinality("teams") = 0 OR (array_ndims("teams") = 1 AND array_lower("teams", 1) = 1))
    AND (cardinality("teams") < 2 OR "teams"[1] <> "teams"[2])
  );

-- RLS, grants privados y relaciones existentes se conservan sin cambios.
COMMIT;
