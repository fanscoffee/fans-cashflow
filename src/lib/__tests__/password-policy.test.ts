import { describe, expect, it } from "vitest"
import { newPasswordSchema } from "../password-policy"

describe("new password policy", () => {
  it.each(["short", "123456", " ".repeat(20), "passwordpassword", "a".repeat(20), "á".repeat(37)])("rejects weak or truncated new passwords", (password) => {
    expect(newPasswordSchema.safeParse(password).success).toBe(false)
  })
  it("allows long passphrases without arbitrary composition rules or silently trimming", () => {
    expect(newPasswordSchema.parse("Esta es una frase personal 2026")).toBe("Esta es una frase personal 2026")
    expect(newPasswordSchema.parse("á".repeat(35) + "ab")).toHaveLength(37)
  })
  it("counts Unicode code points and does not accept padded basic blocklist entries", () => {
    expect(newPasswordSchema.safeParse("😀😃😄😁😆😅😂🙂").success).toBe(false)
    expect(newPasswordSchema.safeParse(" passwordpassword ").success).toBe(false)
    expect(newPasswordSchema.safeParse(" aaaaaaaaaaaaaaa ").success).toBe(false)
    expect(newPasswordSchema.parse("😀😃😄😁😆😅😂🙂abcdefgh")).toBe("😀😃😄😁😆😅😂🙂abcdefgh")
  })
})
