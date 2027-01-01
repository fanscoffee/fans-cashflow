import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { PrismaPg } from "@prisma/adapter-pg"
import { Pool } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { PrismaClient } from "@/generated/prisma/client"
import { withoutPaymentApproval } from "../../prisma/planned-retirements/payment-approval/schema-change.mjs"
import { recoveryMigration } from "../../prisma/planned-retirements/payment-approval/recovery-migration.mjs"
import { withLegacyPaymentApproval } from "./fixtures/payment-approval-schema.mjs"

const primaryUrl = new URL(process.env.AUTH_RATE_LIMIT_TEST_DATABASE_URL!)
const childName = `fans_auth_security_test_${randomBytes(8).toString("hex")}`
const childUrl = new URL(primaryUrl)
childUrl.pathname = `/${childName}`
const admin = new Pool({ connectionString: primaryUrl.toString(), max: 1 })
const pool = new Pool({ connectionString: childUrl.toString(), max: 2 })
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: childUrl.toString() }) })
const container = process.env.TEST_POSTGRES_LOCAL_CONTAINER ?? ""
const dockerHost = process.env.TEST_POSTGRES_LOCAL_DOCKER_HOST ?? ""
const root = process.cwd()
const retirement = readFileSync(path.join(root, "prisma/planned-retirements/payment-approval/retire.sql"), "utf8")
const createdRoles: string[] = []
let created = false
let directory = ""
let configFile = ""
let candidateFile = ""
let beforeFile = ""
let baselineMigrations = ""
let backup = ""
let stagedMigrations = ""
let originalCatalog: unknown
let failedAttemptId = ""
const retirementName = "20270101000000_retire_payment_approval"
const recoveryName = "20270101010000_restore_empty_payment_approval"

function configure(schema: string, migrations: string, url = childUrl) {
  writeFileSync(configFile, `export default ${JSON.stringify({
    schema, migrations: { path: migrations }, datasource: { url: url.toString() },
  })}\n`, { mode: 0o600 })
}

function docker(program: "pg_dump" | "psql", args: string[], input?: string) {
  return execFileSync("docker", [
    "--host", dockerHost, "exec", "-i", container, program, "-U", "postgres", "-d", childName, ...args,
  ], { encoding: "utf8", timeout: 15000, input, stdio: ["pipe", "pipe", "pipe"] })
}

function prisma(args: string[]) {
  try {
    return execFileSync("pnpm", ["exec", "prisma", ...args, "--config", configFile], {
      encoding: "utf8", timeout: 60000, stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, DATABASE_URL: childUrl.toString(), DIRECT_URL: childUrl.toString(), PRISMA_HIDE_UPDATE_MESSAGE: "true" },
    })
  } catch (error) {
    // Los argumentos/config contienen una contraseña sintética; no imprimir el error completo.
    const failure = error as { stdout?: string; stderr?: string }
    writeFileSync(path.join(directory, "prisma-error.txt"), `${failure.stdout ?? ""}\n${failure.stderr ?? ""}`, { mode: 0o600 })
    throw new Error(`Falló Prisma en el ensayo local (${args[0]} ${args[1] ?? ""}); revisar el artefacto privado`)
  }
}

async function catalog() {
  return (await pool.query(`
    SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) AS owner,
      (SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
        'notnull',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum)
        FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
        WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
      (SELECT jsonb_agg(jsonb_build_object('name',conname,'definition',pg_get_constraintdef(oid)) ORDER BY conname)
        FROM pg_constraint WHERE conrelid=c.oid) AS constraints,
      (SELECT jsonb_agg(indexdef ORDER BY indexname) FROM pg_indexes
        WHERE schemaname='public' AND tablename='PaymentApproval') AS indexes,
      (SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
        'privilege',a.privilege_type,'grantable',a.is_grantable)
        ORDER BY a.grantee,a.privilege_type,a.is_grantable)
        FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a) AS privileges
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='PaymentApproval'
  `)).rows
}

async function retire() {
  const client = await pool.connect()
  try {
    await client.query("SET fans.retire_payment_approval = 'approved-after-a2'")
    await client.query(retirement)
  } finally {
    await client.query("ROLLBACK")
    await client.query("RESET fans.retire_payment_approval")
    client.release()
  }
}

async function detail() {
  const payment = await db.payment.findUnique({
    where: { id: "package-payment" },
    include: {
      creditor: true, paymentMethod: true, fundsAccount: true,
      executedBy: { select: { id: true, name: true, email: true } },
      applications: { include: { invoice: true, expense: true, advance: true } },
      fundsMovement: true, statementMovement: true,
    },
  })
  return { ...payment, approvals: [] }
}

async function approvalCount() {
  return Number((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count)
}

describe("Paquete de retirada y recuperación, esquema completo en base local aislada", () => {
  beforeAll(async () => {
    if (primaryUrl.protocol !== "postgresql:" || primaryUrl.hostname !== "127.0.0.1" || !primaryUrl.port ||
        !/^\/fans_auth_security_test_[a-f0-9]+$/.test(primaryUrl.pathname) ||
        !/^[a-f0-9]{12,64}$/.test(container) || !dockerHost.startsWith("unix://")) {
      throw new Error("Este ensayo solo admite el contenedor local creado por pnpm test:postgres:local")
    }
    for (const role of ["anon", "authenticated"]) {
      if (!(await admin.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [role])).rowCount) {
        await admin.query(`CREATE ROLE ${role} NOLOGIN`)
        createdRoles.push(role)
      }
    }
    await admin.query(`CREATE DATABASE "${childName}"`)
    created = true
    await pool.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated")
    directory = mkdtempSync(path.join(tmpdir(), "opencode/payment-approval-package-"))
    configFile = path.join(directory, "prisma.config.mjs")
    candidateFile = path.join(directory, "schema.after.prisma")
    beforeFile = path.join(directory, "schema.before.prisma")
    baselineMigrations = path.join(directory, "baseline-migrations")
    mkdirSync(baselineMigrations)
    const originalNames = readdirSync(path.join(root, "prisma/migrations"), { withFileTypes: true })
      .filter(e => e.isDirectory() && e.name !== retirementName).map(e => e.name)
    if (originalNames.length !== 47) throw new Error("Revisar el historial de referencia del ensayo de retirada")
    for (const name of [...originalNames, "migration_lock.toml"]) {
      cpSync(path.join(root, "prisma/migrations", name), path.join(baselineMigrations, name), { recursive: true })
    }
    const current = readFileSync(path.join(root, "prisma/schema.prisma"), "utf8")
    const legacy = withLegacyPaymentApproval(current)
    expect(withoutPaymentApproval(legacy)).toBe(current)
    writeFileSync(beforeFile, legacy, { mode: 0o600 })
    writeFileSync(candidateFile, current, { mode: 0o600 })
    configure(beforeFile, baselineMigrations)
    const migrationLog = prisma(["migrate", "deploy"])
    writeFileSync(path.join(directory, "migration-log.txt"), migrationLog, { mode: 0o600 })

    await db.user.create({ data: {
      id: "package-user", email: "package@example.test", name: "Persona sintética",
      password: "synthetic-not-a-login", role: "ADMIN",
    } })
    await db.creditor.create({ data: { id: "package-creditor", code: "PKG", type: "SERVICES", name: "Acreedor sintético" } })
    await db.paymentMethod.create({ data: { id: "package-method", type: "BANK_TRANSFER" } })
    await db.fundsAccount.create({ data: {
      id: "package-account", type: "BANK", entity: "BAKERY", description: "Cuenta sintética",
      responsibleUserId: "package-user", theoreticalBalance: 475,
    } })
    await db.expenseCategory.create({ data: { id: "package-category", code: "PKG", name: "Categoría sintética" } })
    await db.currentExpense.create({ data: {
      id: "package-expense", entity: "BAKERY", categoryId: "package-category", creditorId: "package-creditor",
      concept: "Gasto sintético", accrualDate: new Date("2027-01-01"), amount: 25,
      receipt: "NO_RECEIPT", requesterId: "package-user", status: "PAID",
    } })
    await db.payment.create({ data: {
      id: "package-payment", entity: "BAKERY", number: 42, paymentDate: new Date("2027-01-01"),
      paymentMethodId: "package-method", fundsAccountId: "package-account", creditorId: "package-creditor",
      totalAmount: 25, executedById: "package-user", status: "ORDERED",
      excessAuthorizedById: "package-user", excessReason: "Metadato histórico sintético",
      applications: { create: { id: "package-application", destinationType: "EXPENSE", currentExpenseId: "package-expense", appliedAmount: 25 } },
    } })
    await db.fundsMovement.create({ data: {
      id: "package-movement", fundsAccountId: "package-account", entity: "BAKERY",
      type: "PAYMENT_OUTFLOW", amount: -25, paymentId: "package-payment", createdById: "package-user",
    } })
    backup = docker("pg_dump", ["--schema-only", '--table=public."PaymentApproval"', "--strict-names"])
    writeFileSync(path.join(directory, "PaymentApproval.schema.sql"), backup, { mode: 0o600 })
    writeFileSync(path.join(directory, "backup.sha256"), createHash("sha256").update(backup).digest("hex"), { mode: 0o600 })
    originalCatalog = await catalog()
    console.log(`Artefactos privados del ensayo de migración/recuperación: ${directory}`)
  }, 60000)

  afterAll(async () => {
    try {
      await Promise.all([db.$disconnect(), pool.end()])
      if (created) await admin.query(`DROP DATABASE "${childName}"`)
      for (const role of createdRoles) await admin.query(`DROP ROLE ${role}`)
    } finally {
      await admin.end()
    }
  }, 20000)

  it("reproduce las migraciones reales y prepara un diff que solo retira PaymentApproval", async () => {
    const history = (await pool.query('SELECT migration_name,checksum,finished_at,rolled_back_at FROM public."_prisma_migrations"')).rows
    const migrations = readdirSync(baselineMigrations, { withFileTypes: true }).filter(e => e.isDirectory())
    expect(history).toHaveLength(migrations.length)
    for (const row of history) {
      expect(row.finished_at).not.toBeNull()
      expect(row.rolled_back_at).toBeNull()
      expect(row.checksum).toBe(createHash("sha256").update(
        readFileSync(path.join(root, "prisma/migrations", row.migration_name, "migration.sql")),
      ).digest("hex"))
    }
    const diff = prisma(["migrate", "diff", "--from-schema", beforeFile, "--to-schema", candidateFile, "--script"])
    writeFileSync(path.join(directory, "schema-change.sql"), diff, { mode: 0o600 })
    const statements = diff.replace(/--[^\n]*/g, "").split(";").map(s => s.trim()).filter(Boolean)
    expect(statements.filter(s => /^DROP TABLE/.test(s))).toHaveLength(1)
    for (const statement of statements) expect(statement).toMatch(
      /^(?:ALTER TABLE (?:"public"\.)?"PaymentApproval" DROP CONSTRAINT "[^"]+"|DROP TABLE (?:"public"\.)?"PaymentApproval")$/,
    )
  }, 60000)

  it("retira y recupera tras COMMIT con pg_dump/psql, preservando metadatos, permisos y detalle completo", async () => {
    const beforeCatalog = await catalog()
    const beforeDetail = await detail()
    expect(beforeDetail.id).toBe("package-payment")
    expect(beforeDetail.applications).toHaveLength(1)
    expect(beforeDetail.excessReason).toBe("Metadato histórico sintético")
    expect(backup).toContain('CREATE TABLE public."PaymentApproval"')
    expect(backup).toContain('GRANT ALL ON TABLE public."PaymentApproval" TO anon')

    await retire()

    expect(await catalog()).toEqual([])
    expect(await detail()).toEqual(beforeDetail)
    docker("psql", ["--no-psqlrc", "--set=ON_ERROR_STOP=1", "--single-transaction"], backup)
    expect(await catalog()).toEqual(beforeCatalog)
    expect(await detail()).toEqual(beforeDetail)
    expect(await approvalCount()).toBe(0)
    expect(await db.paymentApplication.count()).toBe(1)
    expect(await db.fundsMovement.count()).toBe(1)
    writeFileSync(path.join(directory, "recovery-result.json"), JSON.stringify({
      recoveredAfterCommit: true, catalogEqual: true, fullDetailEqual: true, historicalFieldsPreserved: true,
      targetTableRows: 0, relatedRowsPreserved: true, mainSchemaChanged: false,
    }, null, 2), { mode: 0o600 })
  })

  it("conserva un intento fallido sin habilitación y solo lo marca revertido tras verificar el rollback", async () => {
    const before = await detail()
    stagedMigrations = path.join(directory, "migrations")
    cpSync(baselineMigrations, stagedMigrations, { recursive: true })
    const target = path.join(stagedMigrations, retirementName)
    mkdirSync(target)
    const versioned = readFileSync(path.join(root, "prisma/migrations", retirementName, "migration.sql"), "utf8")
    expect(versioned).toBe(retirement)
    writeFileSync(path.join(target, "migration.sql"), versioned, { mode: 0o600 })
    // Reproduce el destino que no transmite options de arranque: la marca no existe.
    configure(candidateFile, stagedMigrations)
    expect(() => prisma(["migrate", "deploy"])).toThrow("Falló Prisma en el ensayo local")
    expect(await catalog()).toEqual(originalCatalog)
    expect(await detail()).toEqual(before)
    const failed = (await pool.query(`SELECT id,checksum,finished_at,rolled_back_at,applied_steps_count
      FROM public."_prisma_migrations" WHERE migration_name=$1`, [retirementName])).rows
    expect(failed).toEqual([{
      id: expect.any(String), checksum: createHash("sha256").update(retirement).digest("hex"),
      finished_at: null, rolled_back_at: null, applied_steps_count: 0,
    }])
    failedAttemptId = failed[0].id
    prisma(["migrate", "resolve", "--rolled-back", retirementName])
    const reverted = (await pool.query(`SELECT id,checksum,finished_at,rolled_back_at,applied_steps_count
      FROM public."_prisma_migrations" WHERE id=$1`, [failedAttemptId])).rows
    expect(reverted).toEqual([{ ...failed[0], rolled_back_at: expect.any(Date) }])
    expect(await catalog()).toEqual(originalCatalog)
    expect(await detail()).toEqual(before)
  }, 60000)

  it("aplica el mismo SQL habilitado en su sesión y registra la migración 48 sin borrar el intento revertido", async () => {
    const before = await detail()
    // Mantiene SQL/checksum y todos los controles; SET y DDL comparten cliente/sesión.
    await retire()
    configure(candidateFile, stagedMigrations)
    prisma(["migrate", "resolve", "--applied", retirementName])

    expect(await catalog()).toEqual([])
    expect(await detail()).toEqual(before)
    const history = (await pool.query(`SELECT checksum,finished_at,rolled_back_at FROM public."_prisma_migrations"
      WHERE migration_name=$1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [retirementName])).rows
    expect(history).toEqual([{
      checksum: createHash("sha256").update(retirement).digest("hex"), finished_at: expect.any(Date), rolled_back_at: null,
    }])
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL')).rows[0].count).toBe("48")
    expect((await pool.query(`SELECT id FROM public."_prisma_migrations"
      WHERE id=$1 AND rolled_back_at IS NOT NULL AND finished_at IS NULL AND applied_steps_count=0`, [failedAttemptId])).rows)
      .toEqual([{ id: failedAttemptId }])
  }, 60000)

  it("recupera después de la migración confirmada mediante otra migración, sin reescribir historial", async () => {
    const before = await detail()
    // pg_dump añade delimitadores de seguridad de psql; no son SQL del servidor.
    // Se conserva también el dump original completo para la recuperación con psql ensayada arriba.
    const recoverySql = recoveryMigration(backup)
    expect(recoverySql).not.toMatch(/^\\/m)
    const target = path.join(stagedMigrations, recoveryName)
    mkdirSync(target)
    writeFileSync(path.join(target, "migration.sql"), recoverySql, { mode: 0o600 })
    const recoveryUrl = new URL(childUrl)
    recoveryUrl.searchParams.set("options", "-c fans.restore_payment_approval=approved-recovery")
    configure(beforeFile, stagedMigrations, recoveryUrl)
    prisma(["migrate", "deploy"])

    expect(await catalog()).toEqual(originalCatalog)
    expect(await detail()).toEqual(before)
    expect(await approvalCount()).toBe(0)
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL')).rows[0].count).toBe("49")
    expect((await pool.query(`SELECT COUNT(*) AS count FROM public."_prisma_migrations"
      WHERE migration_name=$1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [retirementName])).rows[0].count).toBe("1")
    writeFileSync(path.join(directory, "versioned-recovery-result.json"), JSON.stringify({
      originalMigrations: 47, completedWithRetirement: 48, completedWithRecovery: 49,
      catalogRestored: true, relatedDataPreserved: true, priorHistoryRewritten: false,
    }, null, 2), { mode: 0o600 })
  }, 60000)

  it("rehúsa restaurar sobre una tabla existente y conserva sus filas", async () => {
    await pool.query(`INSERT INTO public."PaymentApproval" ("id","paymentId","userId","type","reason")
      VALUES ('package-evidence','package-payment','package-user','LEGACY','Evidencia sintética')`)
    expect(() => docker("psql", ["--no-psqlrc", "--set=ON_ERROR_STOP=1", "--single-transaction"], backup)).toThrow()
    expect(await approvalCount()).toBe(1)
    await expect(retire()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_NOT_EMPTY" })
    expect(await approvalCount()).toBe(1)
  })
})
