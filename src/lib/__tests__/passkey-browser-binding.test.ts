// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { issuePasskeyBrowserChallenge, passkeyBrowserCookieName, passkeyBrowserCookieOptions, verifyPasskeyBrowserChallenge } from "../passkey-browser-binding"

const request = (token?: string) => new Request("https://cash.example.test", {
  headers: token ? { cookie: `${passkeyBrowserCookieName()}=${token}` } : {},
})

describe("optional passkey browser binding", () => {
  beforeEach(() => {
    vi.stubEnv("PASSKEY_BROWSER_BINDING", "required")
    vi.stubEnv("AUTH_SECRET", "test-secret-for-browser-binding-only-1234")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("preserves the current login by default and does not require a new secret when off", () => {
    vi.stubEnv("PASSKEY_BROWSER_BINDING", "")
    vi.stubEnv("AUTH_SECRET", "")
    expect(issuePasskeyBrowserChallenge(request())).toBeNull()
    expect(verifyPasskeyBrowserChallenge(undefined, "legacy-challenge")).toBe(true)
  })
  it("binds a base64url challenge to a private browser cookie, not an email or device identifier", () => {
    const binding = issuePasskeyBrowserChallenge(request())!
    expect(binding.challenge).toMatch(/^[A-Za-z0-9_-]{86}$/)
    expect(Buffer.from(binding.challenge, "base64url")).toHaveLength(64)
    expect(verifyPasskeyBrowserChallenge(request(binding.token), binding.challenge)).toBe(true)
    expect(verifyPasskeyBrowserChallenge(request(), binding.challenge)).toBe(false)
    expect(verifyPasskeyBrowserChallenge(request("a".repeat(43)), binding.challenge)).toBe(false)
  })
  it("reuses a browser cookie across concurrent attempts without reusing challenges", () => {
    const first = issuePasskeyBrowserChallenge(request())!
    const second = issuePasskeyBrowserChallenge(request(first.token))!
    expect(second.token).toBe(first.token)
    expect(second.challenge).not.toBe(first.challenge)
    expect(verifyPasskeyBrowserChallenge(request(first.token), first.challenge)).toBe(true)
    expect(verifyPasskeyBrowserChallenge(request(first.token), second.challenge)).toBe(true)
  })
  it("rejects malformed, modified or legacy challenges when binding is explicitly required", () => {
    const binding = issuePasskeyBrowserChallenge(request())!
    for (const challenge of ["", "legacy-challenge", "a".repeat(86), binding.challenge.slice(0, 85)]) {
      expect(verifyPasskeyBrowserChallenge(request(binding.token), challenge)).toBe(false)
    }
    const bytes = Buffer.from(binding.challenge, "base64url")
    bytes[0] ^= 1
    expect(verifyPasskeyBrowserChallenge(request(binding.token), bytes.toString("base64url"))).toBe(false)
  })
  it("rejects ambiguous duplicate cookies", () => {
    const binding = issuePasskeyBrowserChallenge(request())!
    const duplicate = new Request("https://cash.example.test", {
      headers: { cookie: `${passkeyBrowserCookieName()}=${binding.token}; ${passkeyBrowserCookieName()}=${binding.token}` },
    })
    expect(verifyPasskeyBrowserChallenge(duplicate, binding.challenge)).toBe(false)
  })
  it("fails closed on unknown mode or missing/changed server secret", () => {
    const binding = issuePasskeyBrowserChallenge(request())!
    vi.stubEnv("AUTH_SECRET", "different-server-secret-long-enough-1234")
    expect(verifyPasskeyBrowserChallenge(request(binding.token), binding.challenge)).toBe(false)
    vi.stubEnv("AUTH_SECRET", "")
    vi.stubEnv("NEXTAUTH_SECRET", "")
    expect(() => issuePasskeyBrowserChallenge(request())).toThrow()
    expect(verifyPasskeyBrowserChallenge(request(binding.token), binding.challenge)).toBe(false)
    vi.stubEnv("PASSKEY_BROWSER_BINDING", "invalid")
    expect(() => issuePasskeyBrowserChallenge(request())).toThrow()
    expect(verifyPasskeyBrowserChallenge(request(binding.token), binding.challenge)).toBe(false)
  })
  it("uses an HttpOnly, SameSite, host-only secure cookie in production", () => {
    vi.stubEnv("NODE_ENV", "production")
    expect(passkeyBrowserCookieName()).toBe("__Host-fans-passkey-browser")
    expect(passkeyBrowserCookieOptions()).toEqual({ httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 600 })
  })
})
