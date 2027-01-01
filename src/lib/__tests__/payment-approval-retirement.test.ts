import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { withoutPaymentApproval } from "../../../prisma/planned-retirements/payment-approval/schema-change.mjs"
import { recoveryMigration } from "../../../prisma/planned-retirements/payment-approval/recovery-migration.mjs"

const root = process.cwd()
const planned = path.join(root, "prisma/planned-retirements/payment-approval/retire.sql")
const sql = readFileSync(planned, "utf8")

describe("Borrador de retirada de aprobaciones, contrato estático sin SQL", () => {
  it("permanece fuera de la ruta de migraciones activas", () => {
    expect(readFileSync(path.join(root, "prisma.config.ts"), "utf8")).toContain('path: "prisma/migrations"')
    for (const entry of readdirSync(path.join(root, "prisma/migrations"), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const migration = readFileSync(path.join(root, "prisma/migrations", entry.name, "migration.sql"), "utf8")
      expect(migration).not.toMatch(/DROP\s+TABLE\s+(?:public\.)?"PaymentApproval"/i)
    }
    expect(planned).not.toContain(`${path.sep}migrations${path.sep}`)
  })

  it("mantiene el modelo y las relaciones hasta cerrar el despliegue y promover la retirada", () => {
    const schema = readFileSync(path.join(root, "prisma/schema.prisma"), "utf8")
    expect(schema).toContain("model PaymentApproval {")
    expect(schema).toMatch(/paymentApprovals\s+PaymentApproval\[\]/)
    expect(schema).toMatch(/approvals\s+PaymentApproval\[\]/)
  })

  it("exige habilitación y bloquea antes de comprobar filas y borrar con RESTRICT", () => {
    expect(sql).toContain("BEGIN ISOLATION LEVEL READ COMMITTED;")
    expect(sql.indexOf("PAYMENT_APPROVAL_RETIREMENT_NOT_APPROVED")).toBeLessThan(sql.indexOf("LOCK TABLE ONLY"))
    expect(sql.indexOf("LOCK TABLE ONLY")).toBeLessThan(sql.indexOf('IF EXISTS (SELECT 1 FROM public."PaymentApproval")'))
    expect(sql.indexOf("PAYMENT_APPROVAL_NOT_EMPTY")).toBeLessThan(sql.indexOf('DROP TABLE public."PaymentApproval" RESTRICT;'))
    expect(sql.trim()).toMatch(/COMMIT;$/)
  })

  it("no incluye borrado de filas, retirada en cascada ni cambios en otras tablas", () => {
    const statements = sql.replace(/--[^\n]*/g, "")
    expect(statements).not.toMatch(/\b(?:DELETE\s+FROM|TRUNCATE|UPDATE\s+public\.|ALTER\s+TABLE)\b/i)
    expect(statements).not.toMatch(/\bDROP\s+TABLE[^;]*\bCASCADE\b/i)
    expect(statements.match(/\bDROP\s+TABLE\b/gi)).toHaveLength(1)
  })

  it("prepara un candidato de 65 modelos sin cambiar el esquema principal ni los campos históricos", () => {
    const schema = readFileSync(path.join(root, "prisma/schema.prisma"), "utf8")
    const candidate = withoutPaymentApproval(schema)
    expect(candidate.match(/^model /gm)).toHaveLength(65)
    expect(candidate).not.toContain("PaymentApproval")
    expect(candidate).toContain("excessAuthorizedById")
    expect(candidate).toContain("excessReason")
    expect(candidate).toContain("model AuthorizationParameter {")
    expect(candidate).toContain("model RecurringContract {")
    expect(readFileSync(path.join(root, "prisma/schema.prisma"), "utf8")).toBe(schema)
  })

  it("rechaza un candidato obsoleto o una relación inesperada, en vez de eliminarla silenciosamente", () => {
    const schema = readFileSync(path.join(root, "prisma/schema.prisma"), "utf8")
    expect(() => withoutPaymentApproval(withoutPaymentApproval(schema))).toThrow("El esquema cambió")
    expect(() => withoutPaymentApproval(`${schema}\n// PaymentApproval: revisar otro consumidor`)).toThrow("Quedan dependencias")
  })

  it("prepara recuperación transaccional sin perder search_path ni quitar los límites de tiempo", () => {
    const dump = `\\restrict synthetic
SET statement_timeout = 0;
SET lock_timeout = 0;
SET client_encoding = 'UTF8';
SELECT pg_catalog.set_config('search_path', '', false);
CREATE TABLE public."PaymentApproval" ("id" text);
\\unrestrict synthetic
`
    const sql = recoveryMigration(dump)
    expect(sql).toContain("PAYMENT_APPROVAL_RECOVERY_NOT_APPROVED")
    expect(sql).toContain("PAYMENT_APPROVAL_ALREADY_EXISTS")
    expect(sql).toContain("SET LOCAL statement_timeout = '15s';")
    expect(sql).not.toContain("statement_timeout = 0")
    expect(sql).toContain("SET LOCAL client_encoding")
    expect(sql).toContain("set_config('search_path', '', true)")
    expect(sql).not.toMatch(/^\\/m)
    expect(sql.trim()).toMatch(/COMMIT;$/)
  })

  it("no acepta datos ni instrucciones psql arbitrarias como copia de recuperación", () => {
    const base = 'CREATE TABLE public."PaymentApproval" ("id" text);\n'
    expect(() => recoveryMigration(`${base}COPY public."PaymentApproval" FROM stdin;\n`)).toThrow("schema-only")
    expect(() => recoveryMigration(`${base}\\connect otra_base\n`)).toThrow("instrucciones psql")
    expect(() => recoveryMigration(`${base}CREATE TABLE public."OtraTabla" ("id" text);\n`)).toThrow("schema-only")
  })
})
