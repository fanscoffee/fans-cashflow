import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { Pool } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { authenticationRateLimitStatement, checkPostgresAuthenticationRateLimit } from "@/lib/authentication-rate-limit-postgres"
import { checkAuthenticationRateLimit } from "@/lib/rate-limit"

const connectionString = process.env.AUTH_RATE_LIMIT_TEST_DATABASE_URL!
const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 2000 })
const otherPool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 2000 })
const hash = (key: string) => createHash("sha256").update(key).digest("hex")
let created = false

describe("PostgreSQL real, exclusivamente en base local desechable", () => {
  beforeAll(async () => {
    const url = new URL(connectionString)
    if (url.hostname !== "127.0.0.1" || !/^\/fans_auth_security_test_[a-f0-9]+$/.test(url.pathname)) {
      throw new Error("Destino de pruebas no admitido")
    }
    const tables = await pool.query("SELECT COUNT(*)::integer AS count FROM pg_tables WHERE schemaname = 'public'")
    if (tables.rows[0].count !== 0) throw new Error("Se exige una base vacía; no se modificará una base existente")
    const version = await pool.query("SELECT version() AS version")
    console.log(`Motor local verificado: ${version.rows[0].version}`)
    await pool.query("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN")
    // Simular grants históricos de Supabase para comprobar que la migración los retira.
    await pool.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated")
    const sql = readFileSync(new URL("../../prisma/migrations/20261230010000_add_authentication_rate_limits/migration.sql", import.meta.url), "utf8")
    await pool.query(sql)
    created = true
  })
  beforeEach(async () => {
    if (!created) throw new Error("Migración local no preparada")
    await pool.query('DELETE FROM public."AuthenticationRateLimit"')
  })
  afterAll(async () => {
    await Promise.all([prisma.$disconnect(), pool.end(), otherPool.end()])
  })

  it("aplica la migración con checks, índice, RLS y sin privilegios/políticas cliente", async () => {
    const result = await pool.query(`
      SELECT c.relrowsecurity AS rls,
        (SELECT COUNT(*)::integer FROM pg_policies WHERE schemaname='public' AND tablename='AuthenticationRateLimit') AS policies,
        has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') AS anon_access,
        has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') AS authenticated_access
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname='AuthenticationRateLimit'
    `)
    expect(result.rows).toEqual([{ rls: true, policies: 0, anon_access: false, authenticated_access: false }])
    const index = await pool.query("SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename='AuthenticationRateLimit'")
    expect(index.rows.map((row) => row.indexname)).toContain("AuthenticationRateLimit_expiresAt_idx")
    await expect(pool.query('INSERT INTO public."AuthenticationRateLimit" VALUES ($1, 0, now())', [hash("invalid-count")])).rejects.toMatchObject({ code: "23514" })
    await expect(pool.query('INSERT INTO public."AuthenticationRateLimit" VALUES ($1, 1, now())', ["invalid-hash"])).rejects.toMatchObject({ code: "23514" })
  })

  it.each(["anon", "authenticated"])("deniega SELECT/INSERT/UPDATE/DELETE al rol %s", async (role) => {
    const client = await pool.connect()
    try {
      await client.query(`SET ROLE ${role}`)
      for (const sql of [
        'SELECT * FROM public."AuthenticationRateLimit"',
        `INSERT INTO public."AuthenticationRateLimit" VALUES (repeat('a',64),1,now())`,
        'UPDATE public."AuthenticationRateLimit" SET "attempts"=1',
        'DELETE FROM public."AuthenticationRateLimit"',
      ]) await expect(client.query(sql)).rejects.toMatchObject({ code: "42501" })
    } finally { await client.query("RESET ROLE"); client.release() }
  })

  it("ejecuta el adaptador Prisma real, bloquea y no extiende la ventana al insistir", async () => {
    expect(await checkPostgresAuthenticationRateLimit(hash("window"), 2, 60000)).toMatchObject({ allowed: true })
    const first = await pool.query('SELECT "expiresAt" FROM public."AuthenticationRateLimit"')
    expect(await checkPostgresAuthenticationRateLimit(hash("window"), 2, 60000)).toMatchObject({ allowed: true })
    expect(await checkPostgresAuthenticationRateLimit(hash("window"), 2, 60000)).toMatchObject({ allowed: false })
    expect(await checkPostgresAuthenticationRateLimit(hash("window"), 2, 60000)).toMatchObject({ allowed: false })
    const last = await pool.query('SELECT "attempts", "expiresAt" FROM public."AuthenticationRateLimit"')
    expect(last.rows[0].attempts).toBe(3)
    expect(last.rows[0].expiresAt).toEqual(first.rows[0].expiresAt)
  })

  it("reinicia el contador al caducar, usando el reloj PostgreSQL sin esperar ni cambiar el reloj del sistema", async () => {
    const key = hash("expiry")
    await checkPostgresAuthenticationRateLimit(key, 1, 60000)
    expect((await checkPostgresAuthenticationRateLimit(key, 1, 60000)).allowed).toBe(false)
    await pool.query(`UPDATE public."AuthenticationRateLimit" SET "expiresAt"=clock_timestamp()-interval '1 second' WHERE "keyHash"=$1`, [key])
    expect((await checkPostgresAuthenticationRateLimit(key, 1, 60000)).allowed).toBe(true)
    expect((await pool.query('SELECT "attempts" FROM public."AuthenticationRateLimit"')).rows[0].attempts).toBe(1)
  })

  it("serializa 32 intentos simultáneos de dos pools independientes con el SQL exacto de la aplicación", async () => {
    const sql = authenticationRateLimitStatement(hash("concurrent"), 5, 60000)
    const results = await Promise.all(Array.from({ length: 32 }, (_, i) =>
      (i % 2 ? pool : otherPool).query(sql.text, sql.values),
    ))
    expect(results.filter((result) => result.rows[0].attempts <= 5)).toHaveLength(5)
    expect((await pool.query('SELECT "attempts" FROM public."AuthenticationRateLimit"')).rows[0].attempts).toBe(6)
  })

  it("limpia como máximo 100 filas caducadas por llamada sin tocar la activa", async () => {
    await pool.query(`INSERT INTO public."AuthenticationRateLimit"
      SELECT lpad(to_hex(n),64,'0'),1,clock_timestamp()-interval '1 second' FROM generate_series(1,151) n`)
    expect((await checkPostgresAuthenticationRateLimit(hash("active"), 10, 60000)).allowed).toBe(true)
    expect((await pool.query('SELECT COUNT(*)::integer AS count FROM public."AuthenticationRateLimit"')).rows[0].count).toBe(52)
    await checkPostgresAuthenticationRateLimit(hash("active"), 10, 60000)
    expect((await pool.query('SELECT COUNT(*)::integer AS count FROM public."AuthenticationRateLimit"')).rows[0].count).toBe(1)
  })

  it("no espera a filas caducadas bloqueadas durante la limpieza SKIP LOCKED", async () => {
    const key = hash("locked-expired")
    await pool.query(`INSERT INTO public."AuthenticationRateLimit" VALUES ($1,1,now()-interval '1 second')`, [key])
    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      await client.query('SELECT * FROM public."AuthenticationRateLimit" WHERE "keyHash"=$1 FOR UPDATE', [key])
      expect((await checkPostgresAuthenticationRateLimit(hash("unrelated"), 10, 60000)).allowed).toBe(true)
      expect((await pool.query('SELECT COUNT(*)::integer AS count FROM public."AuthenticationRateLimit"')).rows[0].count).toBe(2)
    } finally { await client.query("ROLLBACK"); client.release() }
    await checkPostgresAuthenticationRateLimit(hash("unrelated"), 10, 60000)
    expect((await pool.query('SELECT COUNT(*)::integer AS count FROM public."AuthenticationRateLimit"')).rows[0].count).toBe(1)
  })

  it("deniega ante lock_timeout sin incrementar el contador ni degradar a memoria", async () => {
    const key = "locked-active"
    await checkAuthenticationRateLimit(key, 10, 60000)
    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      await client.query('SELECT * FROM public."AuthenticationRateLimit" WHERE "keyHash"=$1 FOR UPDATE', [hash(key)])
      expect(await checkAuthenticationRateLimit(key, 10, 60000)).toEqual({ allowed: false, retryAfterSeconds: 60 })
    } finally { await client.query("ROLLBACK"); client.release() }
    expect((await pool.query('SELECT "attempts" FROM public."AuthenticationRateLimit"')).rows[0].attempts).toBe(1)
  })
})
