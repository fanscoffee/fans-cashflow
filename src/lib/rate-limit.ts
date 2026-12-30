import { createHash } from "node:crypto"

type RateLimitEntry = {
  count: number
  resetAt: number
}

const entries = new Map<string, RateLimitEntry>()

export function requestAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return request.headers.get("x-real-ip")?.trim() || forwarded || "unknown"
}

// This is a local guard. Production deployments should also enforce a distributed
// limit at the trusted reverse proxy or edge.
export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  if (entries.size > 10_000) {
    for (const [entryKey, entry] of entries) {
      if (entry.resetAt <= now) entries.delete(entryKey)
    }
  }
  const current = entries.get(key)
  if (!current || current.resetAt <= now) {
    if (!current && entries.size >= 10_000) {
      for (const [entryKey, entry] of entries) if (entry.resetAt <= now) entries.delete(entryKey)
      if (entries.size >= 10_000) return { allowed: false, retryAfterSeconds: 60 }
    }
    entries.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) }
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
  }

  current.count += 1
  return { allowed: true, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) }
}

// PostgreSQL reutiliza la conexión servidor existente a Supabase. Sigue
// desactivado hasta aplicar/verificar su migración y elegirlo expresamente.
export async function checkAuthenticationRateLimit(key: string, limit: number, windowMs: number) {
  const mode = process.env.AUTH_RATE_LIMIT_BACKEND || "memory"
  if (mode === "memory") return checkRateLimit(key, limit, windowMs)
  if (mode !== "postgres") return { allowed: false, retryAfterSeconds: 60 }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 ||
    !Number.isSafeInteger(windowMs) || windowMs < 1000 || windowMs > 86_400_000) {
    return { allowed: false, retryAfterSeconds: 60 }
  }
  try {
    const { checkPostgresAuthenticationRateLimit } = await import("./authentication-rate-limit-postgres")
    const keyHash = createHash("sha256").update(key).digest("hex")
    return await checkPostgresAuthenticationRateLimit(keyHash, limit, windowMs)
  } catch {
    // Sin consultas de negocio, logs con identificadores ni fallback silencioso.
    // Un backend distribuido elegido pero no disponible deniega nuevos logins.
    return { allowed: false, retryAfterSeconds: 60 }
  }
}
