import { readFileSync } from "node:fs"
import { Pool } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"

const connectionString = process.env.AUTH_RATE_LIMIT_TEST_DATABASE_URL!
const pool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 2000 })
const sql = readFileSync(new URL("../../prisma/planned-retirements/payment-approval/retire.sql", import.meta.url), "utf8")
let created = false

async function removeTestDependents() {
  await pool.query(`
    DROP VIEW IF EXISTS public."ApprovalReadModel";
    DROP TABLE IF EXISTS public."UnexpectedApprovalReference";
    DROP FUNCTION IF EXISTS public.approval_reader();
    DROP TABLE IF EXISTS public."PaymentApproval";
  `)
}

async function runDraft(options: { approved?: boolean; statement?: string; restrictedRole?: boolean; repeatableReadDefault?: boolean } = {}) {
  const client = await pool.connect()
  try {
    await client.query("SELECT set_config('fans.retire_payment_approval', $1, false)", [
      options.approved === false ? "" : "approved-after-a2",
    ])
    if (options.repeatableReadDefault) await client.query("SET default_transaction_isolation = 'repeatable read'")
    if (options.restrictedRole) await client.query("SET ROLE fans_payment_approval_rehearsal")
    return await client.query(options.statement ?? sql)
  } finally {
    // Una sentencia fallida deja la transacción abortada: nunca devolverla así al pool.
    await client.query("ROLLBACK")
    await client.query("RESET ROLE")
    await client.query("RESET fans.retire_payment_approval")
    await client.query("RESET default_transaction_isolation")
    client.release()
  }
}

async function approvalExists() {
  return (await pool.query(`SELECT to_regclass('public."PaymentApproval"') IS NOT NULL AS present`)).rows[0].present
}

describe("Borrador de retirada de PaymentApproval, solo PostgreSQL local desechable", () => {
  beforeAll(async () => {
    const url = new URL(connectionString)
    if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
        !/^\/fans_auth_security_test_[a-f0-9]+$/.test(url.pathname)) {
      throw new Error("Destino de pruebas no admitido")
    }
    const existing = await pool.query(`SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname=ANY($1::text[])`, [
      ["User", "Payment", "PaymentApproval", "PaymentApplication", "FundsMovement", "ApprovalReadModel", "UnexpectedApprovalReference"],
    ])
    if (existing.rowCount) throw new Error("Las tablas de ensayo deben estar ausentes; no se tocarán objetos existentes")
    await pool.query(`
      BEGIN;
      CREATE ROLE fans_payment_approval_rehearsal NOLOGIN;
      CREATE TABLE public."User" ("id" text PRIMARY KEY);
      CREATE TABLE public."Payment" (
        "id" text PRIMARY KEY, "number" integer NOT NULL,
        "totalAmount" numeric(12,2) NOT NULL, "excessAuthorizedById" text, "excessReason" text
      );
      CREATE TABLE public."PaymentApplication" ("id" text PRIMARY KEY, "paymentId" text REFERENCES public."Payment"("id"));
      CREATE TABLE public."FundsMovement" ("id" text PRIMARY KEY, "paymentId" text REFERENCES public."Payment"("id"), "amount" numeric(12,2));
      INSERT INTO public."User" VALUES ('synthetic-user');
      INSERT INTO public."Payment" VALUES ('synthetic-payment',42,25,'synthetic-user','Evidencia histórica sintética');
      INSERT INTO public."PaymentApplication" VALUES ('synthetic-application','synthetic-payment');
      INSERT INTO public."FundsMovement" VALUES ('synthetic-movement','synthetic-payment',-25);
      COMMIT;
    `)
    created = true
  })

  beforeEach(async () => {
    if (!created) throw new Error("Fixture de ensayo no preparada")
    await removeTestDependents()
    // Fixture mínima con las seis columnas, nombres de constraints e índice del contrato real.
    // No se pretende reproducir todo el esquema financiero de producción.
    await pool.query(`
      CREATE TABLE public."PaymentApproval" (
        "id" text NOT NULL, "paymentId" text NOT NULL, "userId" text NOT NULL,
        "type" text NOT NULL, "reason" text NOT NULL,
        "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PaymentApproval_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "PaymentApproval_paymentId_fkey" FOREIGN KEY ("paymentId")
          REFERENCES public."Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "PaymentApproval_userId_fkey" FOREIGN KEY ("userId")
          REFERENCES public."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
      );
      CREATE INDEX "PaymentApproval_paymentId_type_idx" ON public."PaymentApproval"("paymentId","type");
    `)
  })

  afterAll(async () => {
    try {
      if (created) {
        await removeTestDependents()
        await pool.query(`
          DROP TABLE public."FundsMovement";
          DROP TABLE public."PaymentApplication";
          DROP TABLE public."Payment";
          DROP TABLE public."User";
          DROP ROLE fans_payment_approval_rehearsal;
        `)
      }
    } finally {
      await Promise.all([prisma.$disconnect(), pool.end()])
    }
  })

  it("requiere habilitación explícita y conserva la tabla si falta", async () => {
    await expect(runDraft({ approved: false })).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_RETIREMENT_NOT_APPROVED" })
    expect(await approvalExists()).toBe(true)
  })

  it("retira únicamente la tabla vacía y conserva pagos, históricos, aplicaciones y movimientos", async () => {
    const select = { id: true, number: true, totalAmount: true, excessAuthorizedById: true, excessReason: true } as const
    const before = await prisma.payment.findUnique({ where: { id: "synthetic-payment" }, select })
    expect(before?.excessReason).toBe("Evidencia histórica sintética")

    await runDraft()

    expect(await approvalExists()).toBe(false)
    expect(await prisma.payment.findUnique({ where: { id: "synthetic-payment" }, select })).toEqual(before)
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApplication"')).rows[0].count).toBe("1")
    expect((await pool.query('SELECT "amount" FROM public."FundsMovement"')).rows).toEqual([{ amount: "-25.00" }])
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."User"')).rows[0].count).toBe("1")
  })

  it("aborta sin borrar evidencia si existe cualquier aprobación", async () => {
    await pool.query(`INSERT INTO public."PaymentApproval" ("id","paymentId","userId","type","reason")
      VALUES ('synthetic-approval','synthetic-payment','synthetic-user','LEGACY','Evidencia sintética')`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_NOT_EMPTY" })
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count).toBe("1")
  })

  it("no acepta un preflight obsoleto si aparece una fila antes de obtener el bloqueo", async () => {
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count).toBe("0")
    await pool.query(`INSERT INTO public."PaymentApproval" ("id","paymentId","userId","type","reason")
      VALUES ('synthetic-late','synthetic-payment','synthetic-user','LEGACY','Inserción posterior al preflight')`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_NOT_EMPTY" })
    expect(await approvalExists()).toBe(true)
  })

  it.each(["view", "foreign-key"])("RESTRICT conserva una dependencia externa de tipo %s", async (kind) => {
    if (kind === "view") await pool.query('CREATE VIEW public."ApprovalReadModel" AS SELECT "id" FROM public."PaymentApproval"')
    else await pool.query(`CREATE TABLE public."UnexpectedApprovalReference"
      ("id" text REFERENCES public."PaymentApproval"("id"))`)

    await expect(runDraft()).rejects.toMatchObject({ code: "2BP01" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta ante un índice propio adicional en vez de eliminarlo incidentalmente", async () => {
    await pool.query('CREATE INDEX "unexpected_approval_index" ON public."PaymentApproval"("reason")')
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_CONSTRAINTS_OR_INDEXES" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta ante columnas nuevas", async () => {
    await pool.query('ALTER TABLE public."PaymentApproval" ADD COLUMN "unexpected" text')
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_COLUMNS" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta si cambia un índice conservando su nombre", async () => {
    await pool.query(`DROP INDEX public."PaymentApproval_paymentId_type_idx";
      CREATE INDEX "PaymentApproval_paymentId_type_idx" ON public."PaymentApproval"("reason");`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_INDEX_DEFINITION" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta si cambian tipos conservando los mismos nombres de columna", async () => {
    await pool.query('ALTER TABLE public."PaymentApproval" ALTER COLUMN "reason" TYPE varchar(500)')
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_COLUMNS" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta si aparece un default nuevo aunque conserve las columnas", async () => {
    await pool.query(`ALTER TABLE public."PaymentApproval" ALTER COLUMN "reason" SET DEFAULT 'nuevo'`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_DEFAULTS" })
    expect(await approvalExists()).toBe(true)
  })

  it("aborta si cambia una FK conservando su nombre", async () => {
    await pool.query(`ALTER TABLE public."PaymentApproval" DROP CONSTRAINT "PaymentApproval_userId_fkey";
      ALTER TABLE public."PaymentApproval" ADD CONSTRAINT "PaymentApproval_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_UNEXPECTED_FOREIGN_KEYS" })
    expect(await approvalExists()).toBe(true)
  })

  it("fuerza READ COMMITTED aunque la conexión tenga REPEATABLE READ por defecto", async () => {
    const inspected = sql.replace('DROP TABLE public."PaymentApproval" RESTRICT;', () => `
      DO $$ BEGIN
        IF current_setting('transaction_isolation') <> 'read committed' THEN
          RAISE EXCEPTION 'SNAPSHOT_ANTERIOR_AL_BLOQUEO';
        END IF;
      END $$;
      DROP TABLE public."PaymentApproval" RESTRICT;`)
    expect(inspected).not.toBe(sql)
    await runDraft({ statement: inspected, repeatableReadDefault: true })
    expect(await approvalExists()).toBe(false)
  })

  it("detecta una rutina que usa la tabla aunque su cuerpo no tenga dependencia registrada", async () => {
    await pool.query(`CREATE FUNCTION public.approval_reader() RETURNS bigint LANGUAGE plpgsql
      AS $$ BEGIN RETURN (SELECT COUNT(*) FROM public."PaymentApproval"); END $$`)
    await expect(runDraft()).rejects.toMatchObject({ message: "PAYMENT_APPROVAL_ROUTINE_REFERENCE" })
    expect(await approvalExists()).toBe(true)
  })

  it("no confunde cero filas visibles por RLS con tabla vacía", async () => {
    await pool.query(`INSERT INTO public."PaymentApproval" ("id","paymentId","userId","type","reason")
      VALUES ('synthetic-private','synthetic-payment','synthetic-user','LEGACY','No debe ocultarse');
      ALTER TABLE public."PaymentApproval" ENABLE ROW LEVEL SECURITY;
      GRANT ALL ON public."PaymentApproval" TO fans_payment_approval_rehearsal;`)
    const reader = await pool.connect()
    try {
      await reader.query("SET ROLE fans_payment_approval_rehearsal")
      expect((await reader.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count).toBe("0")
    } finally {
      await reader.query("RESET ROLE")
      reader.release()
    }
    await expect(runDraft({ restrictedRole: true })).rejects.toMatchObject({
      code: "42501", message: expect.stringContaining("row-level security"),
    })
    expect((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count).toBe("1")
  })

  it("aborta por lock_timeout ante una escritura pendiente, sin borrarla ni forzar el bloqueo", async () => {
    const writer = await pool.connect()
    try {
      await writer.query("BEGIN")
      await writer.query(`INSERT INTO public."PaymentApproval" ("id","paymentId","userId","type","reason")
        VALUES ('synthetic-pending','synthetic-payment','synthetic-user','LEGACY','Escritura en curso')`)
      await expect(runDraft()).rejects.toMatchObject({ code: "55P03" })
      await writer.query("COMMIT")
      expect((await pool.query('SELECT COUNT(*) AS count FROM public."PaymentApproval"')).rows[0].count).toBe("1")
    } finally {
      await writer.query("ROLLBACK")
      writer.release()
    }
  })

  it("restaura tabla e índices por rollback si falla algo después del DROP", async () => {
    const failure = sql.replace(/\nCOMMIT;\s*$/, "\nSELECT 1 / 0;\nCOMMIT;\n")
    expect(failure).not.toBe(sql)
    await expect(runDraft({ statement: failure })).rejects.toMatchObject({ code: "22012" })
    expect(await approvalExists()).toBe(true)
    expect((await pool.query(`SELECT COUNT(*) AS count FROM pg_indexes
      WHERE schemaname='public' AND tablename='PaymentApproval'`)).rows[0].count).toBe("2")
  })

  it("no trata como éxito silencioso una tabla que ya falta", async () => {
    await pool.query('DROP TABLE public."PaymentApproval"')
    await expect(runDraft()).rejects.toMatchObject({ code: "42P01" })
  })
})
