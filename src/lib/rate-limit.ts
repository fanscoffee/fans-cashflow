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

const incrementWindow = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return {n,redis.call('PTTL',KEYS[1])}"

// Backend REST compatible con Redis/Upstash. Se configura aparte; no crea
// servicios ni cambia el backend de producción de forma implícita.
export async function checkAuthenticationRateLimit(key: string, limit: number, windowMs: number) {
  const mode = process.env.AUTH_RATE_LIMIT_BACKEND || "memory"
  if (mode === "memory") return checkRateLimit(key, limit, windowMs)
  if (mode !== "redis") return { allowed: false, retryAfterSeconds: 60 }
  try {
    const url = process.env.AUTH_RATE_LIMIT_REDIS_URL
    const token = process.env.AUTH_RATE_LIMIT_REDIS_TOKEN
    if (!url || !token || new URL(url).protocol !== "https:") throw new Error("RATE_LIMIT_CONFIGURATION")
    // No transmitir emails/IP en claro en claves ni mensajes.
    const storageKey = `fans:auth:${createHash("sha256").update(key).digest("hex")}`
    const response = await fetch(url, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["EVAL", incrementWindow, 1, storageKey, String(windowMs)]),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) throw new Error("RATE_LIMIT_UNAVAILABLE")
    const data = await response.json()
    if (!Array.isArray(data.result) || data.result.length !== 2) throw new Error("RATE_LIMIT_RESPONSE")
    const [count, ttl] = data.result
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(ttl) || ttl < 0 || ttl > windowMs) throw new Error("RATE_LIMIT_RESPONSE")
    return { allowed: count <= limit, retryAfterSeconds: Math.max(1, Math.ceil(ttl / 1000)) }
  } catch {
    // No degradar silenciosamente a memoria si falla el backend distribuido.
    return { allowed: false, retryAfterSeconds: 60 }
  }
}
