import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { GET, POST } from "../conciliacion/route"
import { POST as importStatement } from "../conciliacion/importar/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    userPaymentAssignment: { findFirst: vi.fn() }, monthlyClose: { findUnique: vi.fn() },
    fundsAccount: { findUnique: vi.fn() }, auditEvent: { create: vi.fn() },
    statementImport: { findFirst: vi.fn(), create: vi.fn() },
    statementMovement: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    payment: { findUnique: vi.fn(), updateMany: vi.fn() }, $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const bank = { id: "bank", entity: "BAKERY", status: "ACTIVE" }
const date = new Date("2026-10-04T12:00:00Z")
const movement = {
  id: "movement-1", fundsAccountId: bank.id, fundsAccount: bank, amount: new Prisma.Decimal(20),
  direction: "OUTFLOW", valueDate: date, status: "PENDING",
}
const payment = {
  id: "payment-1", fundsAccountId: bank.id, executedById: "executor-1",
  entity: bank.entity, totalAmount: new Prisma.Decimal(20), paymentDate: date, status: "ORDERED", reconciled: false,
}
const match = { movementId: movement.id, paymentId: payment.id }
const firstLine = { valueDate: "2026-10-04", description: "Pago proveedor", externalReference: "BAN-1", direction: "SALIDA", amount: "20" }
const secondLine = { valueDate: "2026-11-02", description: "Ingreso", direction: "INFLOW", amount: 40 }
const statement = { fundsAccountId: bank.id, fileName: "extracto.csv", movements: [firstLine, secondLine] }

function request(path = "", body?: object) {
  return new NextRequest(`http://localhost/api/pagos/conciliacion${path}`, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } })
  db.fundsAccount.findUnique.mockResolvedValue(bank)
  db.statementMovement.findUnique.mockResolvedValue(movement)
  db.payment.findUnique.mockResolvedValue(payment)
  db.statementMovement.updateMany.mockResolvedValue({ count: 1 })
  db.payment.updateMany.mockResolvedValue({ count: 1 })
  db.$transaction.mockImplementation(async (run) => run(db))
})

it.each([
  ["", {}], ["?entidad=OBRADOR", { fundsAccount: { entity: "BAKERY" } }],
])("lists unbalanced outgoing statements for the selected entity: %s", async (query, filter) => {
  db.statementMovement.findMany.mockResolvedValue([movement])
  const result = await GET(request(query))
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject([{ id: movement.id }])
  expect(db.statementMovement.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { ...filter, direction: "OUTFLOW", status: { not: "RECONCILED" } },
  }))
})

it("reports an invalid entity and denies users who lack reconciliation assignments", async () => {
  expect((await GET(request("?entity=unknown"))).status).toBe(400)
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  const denied = await GET(request())
  expect(denied.status).toBe(403)
  expect((await denied.json()).code).toBe("PAYMENT_FORBIDDEN")
  expect(db.statementMovement.findMany).not.toHaveBeenCalled()
})

it("reconciles an exact match and records an audit event", async () => {
  db.statementMovement.findUnique.mockResolvedValueOnce(movement).mockResolvedValueOnce({ ...movement, status: "RECONCILED" })
  db.payment.findUnique.mockResolvedValueOnce(payment).mockResolvedValueOnce({ ...payment, status: "RECONCILED", reconciled: true })
  const result = await POST(request("", match))
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({ movement: { status: "RECONCILED" }, payment: { status: "RECONCILED", reconciled: true } })
  expect(db.statementMovement.updateMany).toHaveBeenCalledWith({
    where: { id: movement.id, status: { not: "RECONCILED" }, paymentId: null },
    data: { paymentId: payment.id, status: "RECONCILED", reconciledById: "admin-1", reconciledAt: expect.any(Date) },
  })
  expect(db.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ action: "PAGO_CONCILIADO", recordId: payment.id, after: { movementId: movement.id } }),
  }))
})

it.each([
  { storedMovement: null, status: 404, error: "Movimiento o pago no encontrado" },
  { storedPayment: null, status: 404, error: "Movimiento o pago no encontrado" },
  { storedPayment: { ...payment, executedById: "admin-1" }, status: 409, error: "La conciliación debe hacerla otra persona" },
  { storedMovement: { ...movement, status: "RECONCILED" }, status: 409, error: "El movimiento ya está conciliado" },
  { storedMovement: { ...movement, direction: "INFLOW" }, status: 409, error: "Solo se pueden casar salidas con pagos" },
  { storedMovement: { ...movement, fundsAccountId: "other" }, status: 409, error: "La cuenta del extracto no coincide con la del pago" },
  { storedPayment: { ...payment, entity: "COFFEE_SHOP" }, status: 409, error: "La entidad del extracto no coincide con el pago" },
  { storedPayment: { ...payment, totalAmount: new Prisma.Decimal("19.99") }, status: 409, error: "El importe del extracto no coincide con el pago" },
  { storedPayment: { ...payment, status: "VOID" }, status: 409, error: "No se puede conciliar un pago anulado" },
  { storedPayment: { ...payment, status: "RECONCILED" }, status: 409, error: "El pago ya está conciliado" },
  { storedPayment: { ...payment, status: "CLOSED" }, status: 409, error: "El pago ya está conciliado" },
  { storedPayment: { ...payment, reconciled: true }, status: 409, error: "El pago ya está conciliado" },
])("does not mutate incompatible matches: $error", async ({ storedMovement, storedPayment, status, error }) => {
  if (storedMovement !== undefined) db.statementMovement.findUnique.mockResolvedValue(storedMovement)
  if (storedPayment !== undefined) db.payment.findUnique.mockResolvedValue(storedPayment)
  const result = await POST(request("", match))
  expect(result.status).toBe(status)
  expect((await result.json()).error).toBe(error)
  expect(db.$transaction).not.toHaveBeenCalled()
})

it.each([db.statementMovement.updateMany, db.payment.updateMany])("does not audit a reconciliation that lost a concurrent update", async (update) => {
  update.mockResolvedValue({ count: 0 })
  const result = await POST(request("", match))
  expect(result.status).toBe(409)
  expect((await result.json()).code).toBe("ALREADY_RECONCILED")
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})

it("imports a statement once even if the filename and movement order change", async () => {
  let savedHash: string
  db.statementImport.findFirst.mockImplementation(async ({ where }) => savedHash === where.fileHash ? { id: "import-1" } : null)
  db.statementImport.create.mockImplementation(async ({ data }) => {
    savedHash = data.fileHash
    return { id: "import-1", ...data, movements: data.movements.create }
  })
  const result = await importStatement(request("/importar", statement))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({
    id: "import-1", startDate: "2026-10-04T00:00:00.000Z", endDate: "2026-11-02T00:00:00.000Z",
    movements: [{ amount: 20, direction: "OUTFLOW", externalReference: "BAN-1" }, { amount: 40, direction: "INFLOW", externalReference: null }],
  })
  expect(db.monthlyClose.findUnique).toHaveBeenCalledTimes(2)
  const duplicate = await importStatement(request("/importar", { ...statement, fileName: "copia.csv", movements: [...statement.movements].reverse() }))
  expect(duplicate.status).toBe(409)
  expect((await duplicate.json()).code).toBe("STATEMENT_ALREADY_IMPORTED")
  expect(db.statementImport.create).toHaveBeenCalledOnce()
})

it("rejects unavailable accounts, invalid dates and closed periods before importing movements", async () => {
  const req = () => request("/importar", statement)
  db.fundsAccount.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...bank, status: "BLOCKED" })
  expect((await importStatement(req())).status).toBe(409)
  expect((await importStatement(req())).status).toBe(409)
  expect((await importStatement(request("/importar", { ...statement, movements: [{ ...firstLine, valueDate: "invalid" }] }))).status).toBe(400)
  db.monthlyClose.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ status: "CLOSED" })
  const closed = await importStatement(req())
  expect(closed.status).toBe(409)
  expect((await closed.json()).code).toBe("ACCOUNTING_PERIOD_CLOSED")
  expect(db.statementImport.create).not.toHaveBeenCalled()
})

it("reports a duplicate if another request imports the statement concurrently", async () => {
  db.statementImport.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Conflicto", { code: "P2002", clientVersion: "test" }))
  const result = await importStatement(request("/importar", statement))
  expect(result.status).toBe(409)
  expect((await result.json()).code).toBe("STATEMENT_ALREADY_IMPORTED")
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})
