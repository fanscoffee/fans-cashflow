// @vitest-environment node
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const migration = readFileSync(new URL("../../../prisma/migrations/20261231010000_add_employee_schedule_teams/migration.sql", import.meta.url), "utf8")
const sql = migration.replace(/--[^\n]*/g, "")

describe("schedule team migration contract (static, not a SQL execution)", () => {
  it("defaults existing weeks to cafeteria without changing IDs, revisions, blocks or labor data", () => {
    expect(sql).toContain('CREATE TYPE "EmployeeTeam" AS ENUM (\'COFFEE_SHOP\', \'BAKERY\')')
    expect(sql).toContain('ADD COLUMN "team" "EmployeeTeam" NOT NULL DEFAULT \'COFFEE_SHOP\'')
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE|TRUNCATE|INSERT)\b|DROP (?:TABLE|COLUMN|TYPE)/i)
    expect(sql.match(/ALTER TABLE/g)).toHaveLength(1)
    expect(sql).toContain('ALTER TABLE "EmployeeScheduleWeek"')
  })
  it("replaces Monday-only uniqueness with team/Monday uniqueness in a bounded transaction", () => {
    expect(sql).toContain('ON "EmployeeScheduleWeek"("team", "startsOn")')
    expect(sql).toContain('DROP INDEX "EmployeeScheduleWeek_startsOn_key"')
    expect(sql.indexOf("CREATE UNIQUE INDEX")).toBeLessThan(sql.indexOf("DROP INDEX"))
    expect(sql.trim()).toMatch(/^BEGIN;[\s\S]+COMMIT;$/)
    expect(sql).toContain("SET LOCAL lock_timeout = '5s'")
    expect(sql).toContain("SET LOCAL statement_timeout = '60s'")
  })
  it("does not weaken existing RLS, grants, checks or foreign keys", () => {
    expect(sql).not.toMatch(/\bGRANT\b|CREATE (?:POLICY|FUNCTION)|SECURITY DEFINER|DISABLE ROW LEVEL SECURITY|DROP CONSTRAINT/i)
  })
})
