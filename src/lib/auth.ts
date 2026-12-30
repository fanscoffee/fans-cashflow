import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import bcrypt from "bcryptjs"
import { prisma } from "./prisma"
import { checkAuthenticationRateLimit, requestAddress } from "./rate-limit"
import { FIRST_REACTIVATED_AUTH_VERSION, isUserAccessRevoked } from "./user-access"
import { verifyPasskeyBrowserChallenge } from "./passkey-browser-binding"

const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET

if (process.env.NODE_ENV === "production" && (!authSecret || authSecret.length < 32)) {
  throw new Error("AUTH_SECRET debe tener al menos 32 caracteres en producción")
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : ""
        const password = typeof credentials?.password === "string" ? credentials.password : ""

        if (!email || email.length > 254 || !password || password.length > 1024) return null
        const addressLimit = await checkAuthenticationRateLimit(`password-login:${requestAddress(request)}`, 20, 60_000)
        if (!addressLimit.allowed) return null
        // No crear contadores por emails arbitrarios si la dirección ya se bloqueó.
        const accountLimit = await checkAuthenticationRateLimit(`password-account:${email}`, 10, 15 * 60_000)
        if (!accountLimit.allowed) return null

        const user = await prisma.user.findUnique({ where: { email } })
        if (!user || isUserAccessRevoked(user.authVersion)) return null

        const isValid = await bcrypt.compare(password, user.password)
        if (!isValid) return null

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          authVersion: user.authVersion,
        }
      },
    }),
    Credentials({
      id: "passkey-credentials",
      name: "Passkey",
      credentials: {
        challenge: { label: "WebAuthn challenge", type: "text" },
      },
      async authorize(credentials, request) {
        const challenge = typeof credentials?.challenge === "string" ? credentials.challenge : ""
        if (!challenge) return null
        if (!verifyPasskeyBrowserChallenge(request, challenge)) return null

        const now = new Date()
        const grant = await prisma.webAuthnChallenge.findFirst({
          where: {
            challenge,
            purpose: "AUTHENTICATION",
            expiresAt: { gt: now },
            verifiedAt: { not: null },
            consumedAt: null,
            verifiedUserId: { not: null },
          },
          select: { id: true, verifiedUserId: true },
        })
        if (!grant?.verifiedUserId) return null

        const user = await prisma.user.findUnique({ where: { id: grant.verifiedUserId } })
        if (!user || isUserAccessRevoked(user.authVersion)) return null

        // Consume only after reading the user's version. A concurrent access change
        // removes the grant, or the JWT check rejects the version read before it.
        const consumed = await prisma.webAuthnChallenge.updateMany({
          where: {
            id: grant.id,
            expiresAt: { gt: now },
            verifiedAt: { not: null },
            consumedAt: null,
          },
          data: { consumedAt: now },
        })
        if (consumed.count !== 1) return null

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          authVersion: user.authVersion,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const authVersion = (user as typeof user & { authVersion?: number }).authVersion
        token.role = user.role
        token.id = user.id
        token.authVersion = authVersion
        token.reactivatedAccess = typeof authVersion === "number" && authVersion >= FIRST_REACTIVATED_AUTH_VERSION
        token.authenticatedAt = Math.floor(Date.now() / 1000)
      }

      if (typeof token.id !== "string") return null
      // Los tokens anteriores reciben una ventana de transición al renovar
      // cookie; no pueden seguir renovándose sin un límite absoluto.
      const now = Math.floor(Date.now() / 1000)
      if (token.authenticatedAt === undefined) token.authenticatedAt = now
      if (typeof token.authenticatedAt !== "number" || !Number.isSafeInteger(token.authenticatedAt) ||
        token.authenticatedAt > now || now - token.authenticatedAt >= 8 * 60 * 60) return null

      const currentUser = await prisma.user.findUnique({
        where: { id: token.id },
        select: { id: true, email: true, name: true, role: true, authVersion: true },
      })
      if (!currentUser || isUserAccessRevoked(currentUser.authVersion)) return null
      if (currentUser.authVersion >= FIRST_REACTIVATED_AUTH_VERSION) {
        if (token.reactivatedAccess !== true || token.authVersion !== currentUser.authVersion) return null
      } else if (typeof token.authVersion === "number" && token.authVersion !== currentUser.authVersion) {
        return null
      }

      token.role = currentUser.role
      token.email = currentUser.email
      token.name = currentUser.name
      token.authVersion = currentUser.authVersion
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as string
        session.user.id = token.id as string
      }
      return session
    },
  },
  pages: {
    signIn: "/",
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
  },
  ...(authSecret ? { secret: authSecret } : {}),
})
