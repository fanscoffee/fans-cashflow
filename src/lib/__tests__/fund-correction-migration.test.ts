// @vitest-environment node
import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
const sql = readFileSync(new URL("../../../prisma/migrations/20261231030000_add_fund_addition_corrections/migration.sql", import.meta.url), "utf8").replace(/--[^\n]*/g, "")
it("adds a separate correction ledger without rewriting deposits or closed shifts", () => {
  expect(sql.match(/CREATE TABLE/g)).toHaveLength(1)
  expect(sql).toContain('CREATE TABLE "FundAdditionCorrection"')
  expect(sql).not.toMatch(/\b(?:INSERT|UPDATE\s+"|DELETE\s+FROM|DROP|TRUNCATE|GRANT)\b/i)
  expect(sql).not.toMatch(/ALTER TABLE "(?:FundAddition|Shift|User)"/)
  expect(sql.match(/ON DELETE RESTRICT/g)).toHaveLength(3)
})
it("guards money consistency, revision, private access and bounded transactional execution", () => {
  expect(sql).toContain('"difference" = "amount" - "previousAmount"')
  expect(sql).toContain('"difference" <> 0')
  expect(sql).toContain('"revision" > 0')
  expect(sql).toContain('UNIQUE INDEX "FundAdditionCorrection_fundAdditionId_revision_key"')
  expect(sql).toContain('ON "FundAdditionCorrection"("appliedShiftId")')
  expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
  expect(sql).toContain('REVOKE ALL ON TABLE "FundAdditionCorrection" FROM PUBLIC')
  expect(sql).toContain("'anon', 'authenticated'")
  expect(sql).not.toMatch(/CREATE POLICY|SECURITY DEFINER|DISABLE ROW LEVEL SECURITY/)
  expect(sql.trim()).toMatch(/^BEGIN;[\s\S]+COMMIT;$/)
  expect(sql).toContain("SET LOCAL lock_timeout")
})
