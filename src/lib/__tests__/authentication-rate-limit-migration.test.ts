// @vitest-environment node
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const migration = readFileSync(new URL("../../../prisma/migrations/20261230010000_add_authentication_rate_limits/migration.sql", import.meta.url), "utf8")

describe("optional authentication rate limit migration contract", () => {
  it("is additive and only creates a separate ephemeral table with no user/business relations", () => {
    expect(migration).toContain('CREATE TABLE public."AuthenticationRateLimit"')
    expect(migration).not.toMatch(/\b(?:DROP|TRUNCATE|UPDATE|DELETE|REFERENCES)\b/i)
    expect(migration).not.toMatch(/ALTER TABLE (?!public\."AuthenticationRateLimit")/)
    expect(migration).toContain('"AuthenticationRateLimit_expiresAt_idx"')
    expect(migration).toContain('"attempts" > 0 AND "attempts" <= 1001')
    expect(migration).toContain("^[0-9a-f]{64}$")
  })
  it("keeps RLS and revokes public/client permissions without exposed privileged functions or cron", () => {
    expect(migration).toContain('ALTER TABLE public."AuthenticationRateLimit" ENABLE ROW LEVEL SECURITY')
    expect(migration).toContain('REVOKE ALL ON TABLE public."AuthenticationRateLimit" FROM PUBLIC')
    expect(migration).toContain("ARRAY['anon', 'authenticated']")
    expect(migration).not.toMatch(/SECURITY DEFINER|CREATE (?:OR REPLACE )?(?:FUNCTION|POLICY)|\bGRANT\b|cron/i)
    expect(migration).toContain("SET LOCAL lock_timeout")
    expect(migration.trim()).toMatch(/^--[\s\S]+BEGIN;[\s\S]+COMMIT;$/)
  })
})
