import { afterEach, describe, expect, it, vi } from "vitest"
import { checkAuthenticationRateLimit } from "../rate-limit"

describe("authentication rate limit backends", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  const redis = () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "redis")
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_URL", "https://redis.example.test")
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "test-token")
  }
  it("keeps memory compatibility without contacting an external service", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_BACKEND", "memory")
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    expect((await checkAuthenticationRateLimit("unit-local-key", 1, 60_000)).allowed).toBe(true)
    expect((await checkAuthenticationRateLimit("unit-local-key", 1, 60_000)).allowed).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
  it("atomically counts a Redis window without sending raw account identifiers", async () => {
    redis()
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ result: [1, 60000] }))
      .mockResolvedValueOnce(Response.json({ result: [2, 58000] }))
    vi.stubGlobal("fetch", fetch)
    expect((await checkAuthenticationRateLimit("password-account:private@example.test", 1, 60000)).allowed).toBe(true)
    expect(await checkAuthenticationRateLimit("password-account:private@example.test", 1, 60000)).toEqual({ allowed: false, retryAfterSeconds: 58 })
    const command = JSON.parse(fetch.mock.calls[0][1].body)
    expect(command[0]).toBe("EVAL")
    expect(command[2]).toBe(1)
    expect(command[3]).toMatch(/^fans:auth:[0-9a-f]{64}$/)
    expect(fetch.mock.calls[0][1].body).not.toContain("private@example.test")
  })
  it.each([null, [1, -1], [1, "60000"], [0, 60], [1, 60001]])("denies login if Redis returns an invalid counter/TTL", async (result) => {
    redis()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ result })))
    expect((await checkAuthenticationRateLimit("failed-key", 1, 60000)).allowed).toBe(false)
  })
  it("does not fall back to memory on an outage or incomplete configuration", async () => {
    redis()
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")))
    expect((await checkAuthenticationRateLimit("failed-key", 1, 60000)).allowed).toBe(false)
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "")
    expect((await checkAuthenticationRateLimit("failed-key", 1, 60000)).allowed).toBe(false)
  })
})
