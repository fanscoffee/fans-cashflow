import { afterEach, describe, expect, it, vi } from "vitest"
import { isTrustedMutation } from "../request-security"

describe("browser mutation origins", () => {
  afterEach(() => vi.unstubAllEnvs())
  const request = (headers: HeadersInit = {}, method = "POST") => new Request("https://cash.example.test/api/test", { method, headers })
  it("accepts same-origin browser requests and clients without Origin", () => {
    vi.stubEnv("NEXTAUTH_URL", "https://cash.example.test")
    expect(isTrustedMutation(request({ origin: "https://cash.example.test" }))).toBe(true)
    expect(isTrustedMutation(request())).toBe(true)
  })
  it.each(["https://attacker.example", "null", "https://cash.example.test.attacker.example", "http://cash.example.test"])("rejects an untrusted origin %s", (origin) => {
    vi.stubEnv("NEXTAUTH_URL", "https://cash.example.test")
    expect(isTrustedMutation(request({ origin }))).toBe(false)
  })
  it("does not trust forwarded host and rejects explicitly cross-site requests", () => {
    vi.stubEnv("NEXTAUTH_URL", "https://cash.example.test")
    expect(isTrustedMutation(request({ origin: "https://attacker.example", "x-forwarded-host": "attacker.example" }))).toBe(false)
    expect(isTrustedMutation(request({ "sec-fetch-site": "cross-site" }))).toBe(false)
    expect(isTrustedMutation(request({ origin: "https://attacker.example" }, "GET"))).toBe(true)
  })
})
