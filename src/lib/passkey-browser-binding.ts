import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

// Opt-in: no cambiar la operativa existente antes de probar navegadores reales.
// El secreto de navegador nunca sale en JSON ni se guarda en WebAuthnChallenge.
function mode() { return process.env.PASSKEY_BROWSER_BINDING || "off" }
export function passkeyBrowserCookieName() {
  return process.env.NODE_ENV === "production" ? "__Host-fans-passkey-browser" : "fans-passkey-browser"
}
export function passkeyBrowserCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 600 } as const
}

function browserToken(request?: Request) {
  const name = passkeyBrowserCookieName()
  const matches = (request?.headers.get("cookie") || "").split(";").map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`))
  if (matches.length !== 1) return null
  const value = matches[0].slice(name.length + 1)
  return /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").toString("base64url") === value ? value : null
}

function bindingMac(token: string, random: Uint8Array) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret || secret.length < 32) throw new Error("PASSKEY_BROWSER_BINDING_CONFIGURATION")
  return createHmac("sha256", secret).update("fans-passkey-browser-v1:").update(token).update(":").update(random).digest()
}

export function issuePasskeyBrowserChallenge(request: Request) {
  if (mode() === "off") return null
  if (mode() !== "required") throw new Error("PASSKEY_BROWSER_BINDING_CONFIGURATION")
  const token = browserToken(request) || randomBytes(32).toString("base64url")
  const random = randomBytes(32)
  const challenge = Buffer.concat([random, bindingMac(token, random)]).toString("base64url")
  return { token, challenge }
}

export function verifyPasskeyBrowserChallenge(request: Request | undefined, challenge: string) {
  if (mode() === "off") return true
  if (mode() !== "required" || !/^[A-Za-z0-9_-]{86}$/.test(challenge)) return false
  const token = browserToken(request)
  if (!token) return false
  try {
    const bytes = Buffer.from(challenge, "base64url")
    if (bytes.length !== 64 || bytes.toString("base64url") !== challenge) return false
    return timingSafeEqual(bytes.subarray(32), bindingMac(token, bytes.subarray(0, 32)))
  } catch { return false }
}
