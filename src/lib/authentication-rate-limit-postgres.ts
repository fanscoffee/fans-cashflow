import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"

export function authenticationRateLimitStatement(keyHash: string, limit: number, windowMs: number) {
  // ON CONFLICT serializa el contador por clave incluso entre instancias.
  // El reloj de PostgreSQL, no el del servidor Next, delimita cada ventana.
  // Truncar antes de guardar evita que TIMESTAMPTZ(3) redondee hacia arriba
  // y CEIL anuncie un segundo adicional al abrir o reiniciar la ventana.
  return Prisma.sql`
    INSERT INTO public."AuthenticationRateLimit" AS bucket ("keyHash", "attempts", "expiresAt")
    VALUES (${keyHash}, 1, date_trunc('milliseconds', statement_timestamp()) + ${windowMs} * interval '1 millisecond')
    ON CONFLICT ("keyHash") DO UPDATE SET
      "attempts" = CASE WHEN bucket."expiresAt" <= statement_timestamp() THEN 1
        ELSE LEAST(bucket."attempts" + 1, ${limit + 1}) END,
      "expiresAt" = CASE WHEN bucket."expiresAt" <= statement_timestamp()
        THEN date_trunc('milliseconds', statement_timestamp()) + ${windowMs} * interval '1 millisecond'
        ELSE bucket."expiresAt" END
    RETURNING "attempts",
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expiresAt" - clock_timestamp()))))::integer AS "retryAfterSeconds"
  `
}

export const authenticationRateLimitCleanup = Prisma.sql`
  DELETE FROM public."AuthenticationRateLimit" AS bucket USING (
    SELECT "keyHash" FROM public."AuthenticationRateLimit"
    WHERE "expiresAt" <= statement_timestamp()
    ORDER BY "expiresAt" LIMIT 100 FOR UPDATE SKIP LOCKED
  ) AS expired WHERE bucket."keyHash" = expired."keyHash"
`

export async function checkPostgresAuthenticationRateLimit(keyHash: string, limit: number, windowMs: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`
    await tx.$executeRaw`SET LOCAL statement_timeout = '1000ms'`
    const rows = await tx.$queryRaw<{ attempts: number; retryAfterSeconds: number }[]>(
      authenticationRateLimitStatement(keyHash, limit, windowMs),
    )
    const row = rows[0]
    if (rows.length !== 1 || !row || !Number.isSafeInteger(row.attempts) || row.attempts < 1 ||
      !Number.isSafeInteger(row.retryAfterSeconds) || row.retryAfterSeconds < 1 ||
      row.retryAfterSeconds > Math.ceil(windowMs / 1000)) throw new Error("AUTH_RATE_LIMIT_RESULT")
    // Limpieza acotada e indexada, sin extensiones, cron ni locks de negocio.
    await tx.$executeRaw(authenticationRateLimitCleanup)
    return { allowed: row.attempts <= limit, retryAfterSeconds: row.retryAfterSeconds }
  }, { maxWait: 500, timeout: 2500 })
}
