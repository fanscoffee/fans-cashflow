import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const captured = vi.hoisted(() => ({ options: null as any }))

vi.mock("next-auth", () => ({
  default: vi.fn((options: any) => {
    captured.options = options
    return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
  }),
}))

vi.mock("@auth/prisma-adapter", () => ({
  PrismaAdapter: vi.fn(() => ({})),
}))

vi.mock("bcryptjs", () => ({
  default: { compare: vi.fn() },
}))
vi.mock("../rate-limit", () => ({
  requestAddress: vi.fn(() => "test-address"),
  checkAuthenticationRateLimit: vi.fn(),
}))

vi.mock("../prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    webAuthnChallenge: { findFirst: vi.fn(), updateMany: vi.fn() },
  },
}))

import "../auth"
import bcrypt from "bcryptjs"
import { prisma } from "../prisma"
import { FIRST_REACTIVATED_AUTH_VERSION } from "../user-access"
import { issuePasskeyBrowserChallenge, passkeyBrowserCookieName } from "../passkey-browser-binding"
import { checkAuthenticationRateLimit } from "../rate-limit"

describe("passkey NextAuth provider", () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.unstubAllEnvs())

  it("does not authenticate from a user id alone", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.id === "passkey-credentials")
    expect(provider).toBeDefined()

    await expect(provider.options.authorize({ userId: "admin-user" })).resolves.toBeNull()
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
  })

  it("uses the user bound to a verified one-time challenge", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.id === "passkey-credentials")
    expect(provider).toBeDefined()
    vi.mocked(prisma.webAuthnChallenge.findFirst).mockResolvedValue({ id: "grant-1", verifiedUserId: "real-user" } as any)
    vi.mocked(prisma.webAuthnChallenge.updateMany).mockResolvedValue({ count: 1 } as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "real-user", email: "real@example.com", name: "Real", role: "EMPLEADO", authVersion: 0 } as any)

    await expect(provider.options.authorize({ challenge: "challenge-value", userId: "attacker" })).resolves.toMatchObject({
      id: "real-user",
      email: "real@example.com",
    })
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: "real-user" } })
  })

  it("blocks passkey sign-in for a revoked user even if a verified challenge remains", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.id === "passkey-credentials")
    vi.mocked(prisma.webAuthnChallenge.findFirst).mockResolvedValue({ id: "grant-1", verifiedUserId: "staff-1" } as any)
    vi.mocked(prisma.webAuthnChallenge.updateMany).mockResolvedValue({ count: 1 })
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "staff-1", authVersion: -1 } as any)

    await expect(provider.options.authorize({ challenge: "verified-challenge" })).resolves.toBeNull()
  })

  it("does not issue a login if an access change removed the passkey challenge", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.id === "passkey-credentials")
    vi.mocked(prisma.webAuthnChallenge.findFirst).mockResolvedValue({ id: "grant-1", verifiedUserId: "staff-1" } as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "staff-1", authVersion: 4 } as any)
    vi.mocked(prisma.webAuthnChallenge.updateMany).mockResolvedValue({ count: 0 })

    await expect(provider.options.authorize({ challenge: "removed-challenge" })).resolves.toBeNull()
    expect(prisma.user.findUnique).toHaveBeenCalledBefore(vi.mocked(prisma.webAuthnChallenge.updateMany))
  })
  it("enforces optional browser binding inside the provider, not only the custom signin route", async () => {
    vi.stubEnv("PASSKEY_BROWSER_BINDING", "required")
    vi.stubEnv("AUTH_SECRET", "test-secret-for-browser-binding-only-1234")
    const provider = captured.options.providers.find((item: any) => item.options?.id === "passkey-credentials")
    const request = new Request("http://localhost")
    const binding = issuePasskeyBrowserChallenge(request)!
    expect(await provider.options.authorize({ challenge: binding.challenge }, request)).toBeNull()
    expect(prisma.webAuthnChallenge.findFirst).not.toHaveBeenCalled()
    expect(prisma.webAuthnChallenge.updateMany).not.toHaveBeenCalled()

    vi.mocked(prisma.webAuthnChallenge.findFirst).mockResolvedValue({ id: "grant-1", verifiedUserId: "real-user" } as any)
    vi.mocked(prisma.webAuthnChallenge.updateMany).mockResolvedValue({ count: 1 })
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "real-user", authVersion: 0 } as any)
    const bound = new Request("http://localhost", { headers: { cookie: `${passkeyBrowserCookieName()}=${binding.token}` } })
    expect(await provider.options.authorize({ challenge: binding.challenge }, bound)).toMatchObject({ id: "real-user" })
  })
})

describe("account access and JWT sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(checkAuthenticationRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 60 })
  })

  it("does not create arbitrary account counters or query users once the address is blocked", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.credentials?.password)
    vi.mocked(checkAuthenticationRateLimit).mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 60 })
    expect(await provider.options.authorize({ email: "worker@example.test", password: "previous-password" }, new Request("http://localhost"))).toBeNull()
    expect(checkAuthenticationRateLimit).toHaveBeenCalledTimes(1)
    expect(checkAuthenticationRateLimit).toHaveBeenCalledWith("password-login:test-address", 20, 60000)
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
    expect(bcrypt.compare).not.toHaveBeenCalled()
  })
  it("checks a normalized account limit only after accepting the address", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.credentials?.password)
    vi.mocked(checkAuthenticationRateLimit).mockResolvedValueOnce({ allowed: true, retryAfterSeconds: 60 })
      .mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 900 })
    expect(await provider.options.authorize({ email: " Worker@Example.Test ", password: "previous-password" }, new Request("http://localhost"))).toBeNull()
    expect(checkAuthenticationRateLimit).toHaveBeenNthCalledWith(2, "password-account:worker@example.test", 10, 900000)
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
  })

  it("blocks password sign-in for revoked users without checking the password", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.credentials?.password)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "staff-1", password: "old-hash", authVersion: -1 } as any)

    await expect(provider.options.authorize({
      email: "staff@example.com", password: "previous-password",
    }, new Request("http://localhost"))).resolves.toBeNull()
    expect(bcrypt.compare).not.toHaveBeenCalled()
  })

  it("keeps sessions valid for users who still have access", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ authVersion: 1, id: "staff-1", email: "staff@example.com", name: "Staff", role: "EMPLEADO" } as any)

    await expect(captured.options.callbacks.jwt({
      token: { id: "staff-1", authVersion: 1 },
    })).resolves.toMatchObject({ id: "staff-1", role: "EMPLEADO", authVersion: 1 })
  })

  it("invalidates JWTs after a password reset", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ authVersion: 2, id: "user-1", email: "user@example.com", name: "User", role: "EMPLEADO" } as any)

    await expect(captured.options.callbacks.jwt({
      token: { id: "user-1", role: "EMPLEADO", authVersion: 1 },
    })).resolves.toBeNull()
  })
  it("limits newly authenticated sessions to eight hours without extending their initial login timestamp", async () => {
    const user = { id: "staff-1", authVersion: 0, role: "EMPLOYEE" }
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user as any)
    const issued = Math.floor(Date.now() / 1000)
    const token = await captured.options.callbacks.jwt({ token: {}, user })
    expect(token.authenticatedAt).toBeGreaterThanOrEqual(issued)
    expect(captured.options.session.maxAge).toBe(28800)
    const refreshed = await captured.options.callbacks.jwt({ token })
    expect(refreshed.authenticatedAt).toBe(token.authenticatedAt)
    expect(await captured.options.callbacks.jwt({ token: { ...token, authenticatedAt: issued - 28801 } })).toBeNull()
  })
  it("gives legacy tokens a single transition window rather than exempting every renewal", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "staff-1", role: "EMPLOYEE", authVersion: 0 } as any)
    const now = Math.floor(Date.now() / 1000)
    const renewed = await captured.options.callbacks.jwt({ token: { id: "staff-1", authVersion: 0 } })
    expect(renewed.authenticatedAt).toBeGreaterThanOrEqual(now)
    expect((await captured.options.callbacks.jwt({ token: renewed })).authenticatedAt).toBe(renewed.authenticatedAt)
    expect(await captured.options.callbacks.jwt({ token: { ...renewed, authenticatedAt: now - 28801 } })).toBeNull()
  })
  it.each(["invalid", null, 1.5, Number.MAX_SAFE_INTEGER])("rejects malformed or future authentication timestamps (%s)", async (authenticatedAt) => {
    expect(await captured.options.callbacks.jwt({ token: { id: "staff-1", authenticatedAt } })).toBeNull()
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
  })

  it.each([undefined, 0, -1])("invalidates sessions for a revoked user (token version: %s)", async (authVersion) => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ authVersion: -1, id: "staff-1", role: "EMPLEADO" } as any)

    await expect(captured.options.callbacks.jwt({
      token: { id: "staff-1", role: "EMPLEADO", authVersion },
    })).resolves.toBeNull()
  })

  it("allows a fresh sign-in after reactivation but keeps pre-revocation sessions invalid", async () => {
    const provider = captured.options.providers.find((item: any) => item.options?.credentials?.password)
    const restoredUser = {
      id: "staff-1", email: "staff@example.com", name: "Staff", role: "EMPLEADO",
      password: "replacement-hash", authVersion: FIRST_REACTIVATED_AUTH_VERSION,
    }
    vi.mocked(prisma.user.findUnique).mockResolvedValue(restoredUser as any)
    vi.mocked(bcrypt.compare).mockImplementation(((_password: string, hash: string) =>
      Promise.resolve(_password === "new-secret" && hash === restoredUser.password)) as typeof bcrypt.compare)
    const request = new Request("http://localhost")

    for (const authVersion of [undefined, 4, FIRST_REACTIVATED_AUTH_VERSION]) {
      await expect(captured.options.callbacks.jwt({
        token: { id: restoredUser.id, authVersion },
      })).resolves.toBeNull()
    }

    await expect(provider.options.authorize({ email: restoredUser.email, password: "old-secret" }, request)).resolves.toBeNull()
    const user = await provider.options.authorize({ email: restoredUser.email, password: "new-secret" }, request)
    const fresh = await captured.options.callbacks.jwt({ token: {}, user })
    expect(fresh).toMatchObject({
      id: restoredUser.id, authVersion: FIRST_REACTIVATED_AUTH_VERSION, reactivatedAccess: true,
    })
    await expect(captured.options.callbacks.jwt({ token: fresh })).resolves.toMatchObject({ id: restoredUser.id })

    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...restoredUser, authVersion: FIRST_REACTIVATED_AUTH_VERSION + 1 } as any)
    await expect(captured.options.callbacks.jwt({ token: fresh })).resolves.toBeNull()
  })
})
