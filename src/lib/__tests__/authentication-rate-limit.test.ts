import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: vi.fn() } }))
import { prisma } from "@/lib/prisma"
import { checkAuthenticationRateLimit } from "../rate-limit"
import { authenticationRateLimitCleanup, authenticationRateLimitStatement } from "../authentication-rate-limit-postgres"

const tx = { $executeRaw: vi.fn(), $queryRaw: vi.fn() }

describe("authentication rate limit backends", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (run: any) => run(tx))
    tx.$queryRaw.mockResolvedValue([{ attempts: 1, retryAfterSeconds: 60 }])
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it("keeps memory compatibility without contacting Supabase or another service", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "")
    vi.stubGlobal("fetch", vi.fn())
    expect((await checkAuthenticationRateLimit("unit-local-key", 1, 60_000)).allowed).toBe(true)
    expect((await checkAuthenticationRateLimit("unit-local-key", 1, 60_000)).allowed).toBe(false)
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("uses the existing Prisma connection with atomic SQL, hashed keys and bounded timeouts/cleanup", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "postgres")
    vi.stubGlobal("fetch", vi.fn())
    expect((await checkAuthenticationRateLimit("password-account:private@example.test", 1, 60000)).allowed).toBe(true)
    const sql = tx.$queryRaw.mock.calls[0][0]
    expect(sql.text).toContain('ON CONFLICT ("keyHash") DO UPDATE')
    expect(sql.values[0]).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(sql)).not.toContain("private@example.test")
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { maxWait: 500, timeout: 2500 })
    expect(tx.$executeRaw.mock.calls[0][0][0]).toContain("lock_timeout")
    expect(tx.$executeRaw.mock.calls[1][0][0]).toContain("statement_timeout")
    expect(tx.$executeRaw.mock.calls[2][0]).toBe(authenticationRateLimitCleanup)
    expect(tx.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(tx.$queryRaw.mock.invocationCallOrder[0])
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.$executeRaw.mock.invocationCallOrder[2])
    expect(authenticationRateLimitCleanup.text).toContain("LIMIT 100 FOR UPDATE SKIP LOCKED")
    expect(fetch).not.toHaveBeenCalled()
  })

  it("denies over-limit attempts without extending the window", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "postgres")
    tx.$queryRaw.mockResolvedValue([{ attempts: 2, retryAfterSeconds: 58 }])
    expect(await checkAuthenticationRateLimit("account", 1, 60000)).toEqual({ allowed: false, retryAfterSeconds: 58 })
    const sql = authenticationRateLimitStatement("a".repeat(64), 1, 60000)
    expect(sql.text).toContain('ELSE bucket."expiresAt" END')
    expect(sql.text).toContain('LEAST(bucket."attempts" + 1,')
    expect(sql.text).toContain("statement_timestamp()")
    expect(sql.text.match(/date_trunc\('milliseconds', statement_timestamp\(\)\)/g)).toHaveLength(2)
  })

  it.each([
    { rows: [] }, { rows: [{ attempts: 0, retryAfterSeconds: 60 }] },
    { rows: [{ attempts: 1, retryAfterSeconds: 0 }] }, { rows: [{ attempts: 1, retryAfterSeconds: 61 }] },
    { rows: [{ attempts: "1", retryAfterSeconds: 60 }] },
  ])("fails closed on invalid database results ($rows)", async ({ rows }) => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "postgres")
    tx.$queryRaw.mockResolvedValue(rows)
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2)
  })

  it("fails closed on an absent table, exhausted pool, timeout or failed cleanup, without using memory", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "postgres")
    tx.$queryRaw.mockRejectedValueOnce(new Error("relation does not exist"))
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("pool unavailable"))
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
    tx.$executeRaw.mockRejectedValueOnce(new Error("timeout"))
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
    tx.$executeRaw.mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockRejectedValueOnce(new Error("cleanup failed"))
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
  })

  it.each(["redis", "unknown"])("does not contact an unapproved provider (%s)", async (mode) => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", mode)
    vi.stubGlobal("fetch", vi.fn())
    expect((await checkAuthenticationRateLimit("account", 1, 60000)).allowed).toBe(false)
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([[0, 1000], [1001, 1000], [1, 999], [1, 86_400_001], [1.5, 60000]])("rejects invalid limits before connecting", async (limit, windowMs) => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "postgres")
    expect((await checkAuthenticationRateLimit("account", limit, windowMs)).allowed).toBe(false)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})
