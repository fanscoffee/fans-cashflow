import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/auth", () => ({
  signIn: vi.fn(),
}))

import { signIn } from "@/lib/auth"
import { POST } from "../route"
import { issuePasskeyBrowserChallenge, passkeyBrowserCookieName } from "@/lib/passkey-browser-binding"

function request(body: unknown, cookie?: string) {
  return new Request("http://localhost/api/auth/passkey-signin", {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  })
}

describe("POST /api/auth/passkey-signin", () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.unstubAllEnvs())

  it("rejects a user id without a verified challenge", async () => {
    const response = await POST(request({ userId: "admin-user" }))

    expect(response.status).toBe(400)
    expect(signIn).not.toHaveBeenCalled()
  })

  it("only forwards the challenge to the protected provider", async () => {
    vi.mocked(signIn).mockResolvedValue({} as never)
    const challenge = "challenge-value-1234"

    const response = await POST(request({ challenge }))

    expect(response.status).toBe(200)
    expect(signIn).toHaveBeenCalledWith("passkey-credentials", {
      challenge,
      redirect: false,
    })
  })
  it("requires the issuing browser when the additional guard is explicitly enabled", async () => {
    vi.stubEnv("PASSKEY_BROWSER_BINDING", "required")
    vi.stubEnv("AUTH_SECRET", "test-secret-for-browser-binding-only-1234")
    const binding = issuePasskeyBrowserChallenge(request({}))!
    expect((await POST(request({ challenge: binding.challenge }))).status).toBe(401)
    expect(signIn).not.toHaveBeenCalled()
    expect((await POST(request({ challenge: binding.challenge }, `${passkeyBrowserCookieName()}=${binding.token}`))).status).toBe(200)
    expect(signIn).toHaveBeenCalledTimes(1)
  })
})
