import { NextResponse } from "next/server"
import { generateAuthenticationOptions } from "@simplewebauthn/server"
import { prisma } from "@/lib/prisma"
import { checkAuthenticationRateLimit, requestAddress } from "@/lib/rate-limit"
import { isTrustedMutation } from "@/lib/request-security"
import { FIRST_ACTIVE_AUTH_VERSION } from "@/lib/user-access"
import { issuePasskeyBrowserChallenge, passkeyBrowserCookieName, passkeyBrowserCookieOptions } from "@/lib/passkey-browser-binding"
import {
  AUTHENTICATION_CHALLENGE,
  challengeExpiresAt,
  RP_ID,
  transportsFromJSON,
} from "@/lib/webauthn"

type PasskeyRow = { id: string; credentialId: string; transports: string | null }

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) return NextResponse.json({ error: "Origen no autorizado" }, { status: 403 })
  try {
    const rateLimit = await checkAuthenticationRateLimit(`passkey-options:${requestAddress(request)}`, 10, 60_000)
    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Demasiadas solicitudes" }, { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } })
    }
    const body = await request.json().catch(() => ({}))
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : ""
    if (email.length > 254) return NextResponse.json({ error: "Email no válido" }, { status: 400 })

    let passkeys: PasskeyRow[] = []
    let userId: string | null = null

    if (email) {
      const user = await prisma.user.findUnique({
        where: { email, authVersion: { gte: FIRST_ACTIVE_AUTH_VERSION } },
        select: { id: true, passkeys: { select: { id: true, credentialId: true, transports: true } } },
      })
      if (user) {
        userId = user.id
        passkeys = user.passkeys
      }
    } else {
      const allPasskeys = await prisma.passkey.findMany({
        where: { user: { authVersion: { gte: FIRST_ACTIVE_AUTH_VERSION } } },
        select: { id: true, credentialId: true, transports: true },
      })
      passkeys = allPasskeys
    }

    if (passkeys.length === 0) {
      return NextResponse.json(
        { error: "No hay passkeys registradas para este usuario" },
        { status: 404 }
      )
    }

    const binding = issuePasskeyBrowserChallenge(request)
    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      // SimpleWebAuthn interpreta strings como UTF-8 y los recodifica.
      ...(binding ? { challenge: new Uint8Array(Buffer.from(binding.challenge, "base64url")) } : {}),
      allowCredentials: passkeys.map((pk) => ({
        id: pk.credentialId,
        transports: transportsFromJSON(pk.transports),
      })),
      userVerification: "required",
    })

    await prisma.webAuthnChallenge.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    })
    await prisma.webAuthnChallenge.create({
      data: {
        challenge: options.challenge,
        purpose: AUTHENTICATION_CHALLENGE,
        userId,
        expiresAt: challengeExpiresAt(),
      },
    })

    const response = NextResponse.json(options, { headers: { "Cache-Control": "private, no-store" } })
    if (binding) response.cookies.set(passkeyBrowserCookieName(), binding.token, passkeyBrowserCookieOptions())
    return response
  } catch (error) {
    console.error("Error generating authentication options:", error)
    return NextResponse.json(
      { error: "Error al generar opciones" },
      { status: 500 }
    )
  }
}
