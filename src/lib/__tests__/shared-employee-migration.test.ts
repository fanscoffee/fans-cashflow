// @vitest-environment node
import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const source = readFileSync(new URL("../../../prisma/migrations/20261231020000_add_shared_employee_teams/migration.sql", import.meta.url), "utf8")
const sql = source.replace(/--[^\n]*/g, "")
it("adds only a private profile field with an empty legacy fallback, without assigning people or modifying histories", () => {
  expect(sql).toContain('ADD COLUMN "teams" "EmployeeTeam"[] NOT NULL DEFAULT ARRAY[]::"EmployeeTeam"[]')
  expect(sql.match(/ALTER TABLE/g)).toHaveLength(1)
  expect(sql).toContain('ALTER TABLE "EmployeeProfile"')
  expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|TRUNCATE|DROP|GRANT)\b|CREATE (?:POLICY|FUNCTION)|DISABLE ROW LEVEL SECURITY/i)
  expect(sql).not.toMatch(/User|EmployeeScheduleBlock|EmployeePayslip|EmployeeVacation/)
})
it("bounds membership to two different, non-null, one-dimensional teams and runs transactionally with timeouts", () => {
  expect(sql).toContain('cardinality("teams") <= 2')
  expect(sql).toContain('array_position("teams", NULL) IS NULL')
  expect(sql).toContain('array_ndims("teams") = 1')
  expect(sql).toContain('"teams"[1] <> "teams"[2]')
  expect(sql.trim()).toMatch(/^BEGIN;[\s\S]+COMMIT;$/)
  expect(sql).toContain("SET LOCAL lock_timeout")
  expect(sql).toContain("SET LOCAL statement_timeout")
})
