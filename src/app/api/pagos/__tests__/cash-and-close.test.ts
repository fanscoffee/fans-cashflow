import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { getIndicators } from "@/lib/payments"
import { GET as listCash, POST as recordCash } from "../caja/route"
import { GET as listCloses, POST as closeMonth } from "../cierres/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    userPaymentAssignment: { findFirst: vi.fn() }, auditEvent: { create: vi.fn() },
    fundsAccount: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    fundsMovement: { create: vi.fn() },
    cashCount: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    cashReplenishment: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    monthlyClose: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    statementMovement: { count: vi.fn() }, closeMetric: { deleteMany: vi.fn(), createMany: vi.fn() },
    payment: { findMany: vi.fn(), aggregate: vi.fn() }, currentExpense: { aggregate: vi.fn() },
    invoice: { count: vi.fn() }, advance: { count: vi.fn() }, $transaction: vi.fn(), $executeRaw: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const account = { id: "cash", entity: "BAKERY", fixedFloat: "100", type: "PETTY_CASH", status: "ACTIVE", responsibleUserId: "custodian-1" }
const date = new Date("2026-10-04")
const count = { id: "count-1", date, fundsAccountId: account.id, status: "VALIDATED" }
const countInput = { action: "ARQUEO", fundsAccountId: account.id, custodianId: "custodian-1", date: "2026-10-04", countedCash: 60, receipts: 40 }
const topUp = { action: "REPONER", fundsAccountId: account.id, cashCountId: count.id, amount: 40, justifiedAmount: 40 }
const period = { entity: "BAKERY", year: 2026, month: 10 }

function request(path: string, data?: object) {
  return new NextRequest(`http://localhost/api/pagos/${path}`, { method: data ? "POST" : "GET", body: data && JSON.stringify(data) })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } })
  db.$transaction.mockImplementation(async (run) => run(db))
  db.fundsAccount.findUnique.mockResolvedValue(account)
  db.cashCount.findUnique.mockResolvedValue(count)
  db.cashCount.create.mockImplementation(async ({ data }) => ({ id: count.id, ...data }))
  db.cashReplenishment.create.mockImplementation(async ({ data }) => ({ id: "top-up", ...data }))
  db.statementMovement.count.mockResolvedValue(0)
  db.monthlyClose.upsert.mockImplementation(async ({ create }) => ({ id: "close-1", ...create }))
})

it.each(["", "?entity=OBRADOR"])("lists petty cash and monthly closures with an optional entity filter: %s", async (query) => {
  db.fundsAccount.findMany.mockResolvedValue([account])
  db.cashCount.findMany.mockResolvedValue([count])
  db.cashReplenishment.findMany.mockResolvedValue([])
  db.monthlyClose.findMany.mockResolvedValue([period])
  expect(await (await listCash(request(`caja${query}`))).json()).toMatchObject({ accounts: [account], counts: [{ id: count.id }], replenishments: [] })
  expect(await (await listCloses(request(`cierres${query}`))).json()).toEqual([period])
  expect(db.fundsAccount.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { ...(query ? { entity: "BAKERY" } : {}), type: "PETTY_CASH", status: "ACTIVE" },
  }))
  expect(db.monthlyClose.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: query ? { entity: "BAKERY" } : {} }))
})

it.each([listCash, listCloses])("does not list financial data without reconciliation access", async (handler) => {
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  const result = await handler(request("caja"))
  expect(result.status).toBe(403)
  expect((await result.json()).code).toBe("PAYMENT_FORBIDDEN")
})

it.each([
  { cash: 60, notes: undefined, status: "VALIDATED", variance: 0 },
  { cash: 58.55, notes: "Diferencia registrada", status: "ISSUE", variance: -1.45 },
])("records a $status petty-cash count and audits the exact variance", async ({ cash, notes, status, variance }) => {
  const result = await recordCash(request("caja", { ...countInput, countedCash: cash, notes }))
  expect(result.status).toBe(201)
  expect(await result.json()).toMatchObject({ fixedFloat: 100, verifierId: "admin-1", countedCash: cash, receipts: 40, variance, notes: notes ?? null, status })
  expect(db.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "ARQUEO_CAJA", after: { variance } }) }))
})

it.each([
  { storedAccount: null, status: 409 },
  { storedAccount: { ...account, type: "BANK" }, status: 409 },
  { storedAccount: { ...account, status: "CLOSED" }, status: 409 },
  { fields: { custodianId: "admin-1" }, status: 409 },
  { fields: { custodianId: "other-custodian" }, status: 409 },
  { fields: { date: "invalid" }, status: 400 },
  { fields: { receipts: -1 }, status: 400 },
])("does not record a count with an invalid account, verifier or value ($status)", async ({ storedAccount, fields, status }) => {
  if (storedAccount !== undefined) db.fundsAccount.findUnique.mockResolvedValue(storedAccount)
  expect((await recordCash(request("caja", { ...countInput, ...fields }))).status).toBe(status)
  expect(db.cashCount.create).not.toHaveBeenCalled()
})

it("replenishes exactly the justified amount once and increments the cash balance", async () => {
  db.cashReplenishment.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "top-up" })
  const replenish = () => recordCash(request("caja", topUp))
  const first = await replenish()
  expect(first.status).toBe(201)
  expect(await first.json()).toMatchObject({ cashCountId: count.id, amount: 40, justifiedAmount: 40, status: "EXECUTED" })
  expect(db.fundsMovement.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ type: "CASH_REPLENISHMENT", sourceId: "top-up", amount: 40 }),
  }))
  expect(db.fundsAccount.update).toHaveBeenCalledWith({ where: { id: account.id }, data: { theoreticalBalance: { increment: 40 } } })
  const duplicate = await replenish()
  expect(duplicate.status).toBe(409)
  expect((await duplicate.json()).code).toBe("CASH_COUNT_ALREADY_REPLENISHED")
  expect(db.cashReplenishment.create).toHaveBeenCalledOnce()
})

it.each([
  { fields: { justifiedAmount: 39.99 } },
  { storedCount: null },
  { storedCount: { ...count, fundsAccountId: "another" } },
  { storedCount: { ...count, status: "ISSUE" } },
])("does not replenish from an unjustified or invalid count", async ({ fields, storedCount }) => {
  if (storedCount !== undefined) db.cashCount.findUnique.mockResolvedValue(storedCount)
  expect((await recordCash(request("caja", { ...topUp, ...fields }))).status).toBe(409)
  expect(db.fundsAccount.update).not.toHaveBeenCalled()
})

it("refuses a monthly close when already closed or with unreconciled movements", async () => {
  db.monthlyClose.findUnique.mockResolvedValueOnce({ status: "CLOSED" })
  expect((await closeMonth(request("cierres", period))).status).toBe(409)
  db.monthlyClose.findUnique.mockResolvedValueOnce({ status: "OPEN" })
  db.statementMovement.count.mockResolvedValueOnce(3)
  const pending = await closeMonth(request("cierres", period))
  expect(pending.status).toBe(409)
  expect(await pending.json()).toMatchObject({ pending: 3, pendientes: 3 })
  expect(db.monthlyClose.upsert).not.toHaveBeenCalled()
})

it.each([
  { payments: [], cash: null, expectedShare: 0 },
  { payments: [{ totalAmount: 80, excessAuthorizedById: "owner" }, { totalAmount: 20 }], cash: 20, expectedShare: 20 },
])("calculates a $expectedShare% cash share for the accounting period", async ({ payments, cash, expectedShare }) => {
  db.payment.findMany.mockResolvedValue(payments)
  db.payment.aggregate.mockResolvedValue({ _sum: { totalAmount: cash } })
  db.currentExpense.aggregate.mockResolvedValue({ _sum: {} })
  const indicators = await getIndicators("BAKERY", new Date("2026-10-01"), new Date("2026-11-01"))
  expect(indicators.P3.amount.toNumber()).toBe(cash ?? 0)
  expect(indicators.P3.percentage.toNumber()).toBe(expectedShare)
})

function closePeriodWithPayments() {
  db.monthlyClose.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "close-1", status: "CLOSED" })
  db.payment.findMany.mockResolvedValue([
    { totalAmount: 80, excessAuthorizedById: "owner" },
    { totalAmount: 10, excessAuthorizedById: null },
    { totalAmount: 30, excessAuthorizedById: null },
  ])
  db.payment.aggregate.mockResolvedValue({ _sum: { totalAmount: 30 } })
  db.currentExpense.aggregate.mockResolvedValueOnce({ _sum: { amount: new Prisma.Decimal("8.25") } }).mockResolvedValueOnce({ _sum: {} })
  db.invoice.count.mockResolvedValue(2)
  db.advance.count.mockResolvedValue(1)
  return closeMonth(request("cierres", { ...period, notes: "Revisado" }))
}

it("replaces the monthly close's recorded expense and authorization metrics", async () => {
  const close = await closePeriodWithPayments()
  expect(close.status).toBe(200)
  expect(await close.json()).toMatchObject({ status: "CLOSED" })
  expect(db.monthlyClose.upsert).toHaveBeenCalledWith(expect.objectContaining({
    create: expect.objectContaining({ ...period, status: "CLOSED", notes: "Revisado", closedById: "admin-1" }),
  }))
  expect(db.closeMetric.deleteMany).toHaveBeenCalledWith({ where: { closeId: "close-1" } })
  expect(db.closeMetric.createMany).toHaveBeenCalledWith({ data: expect.arrayContaining([
    { closeId: "close-1", code: "P1", amount: 80, quantity: 1, percentage: null },
    { closeId: "close-1", code: "P1c", amount: null, quantity: null, percentage: null },
    { closeId: "close-1", code: "P4", amount: 8.25, quantity: null, percentage: null },
  ]) })
  expect(db.invoice.count).not.toHaveBeenCalled()
})

it("persists the P3 cash amount and its percentage of total payments", async () => {
  const close = await closePeriodWithPayments()
  expect(close.status).toBe(200)
  expect(db.closeMetric.createMany).toHaveBeenCalledWith({ data: expect.arrayContaining([
    { closeId: "close-1", code: "P3", amount: 30, percentage: 25, quantity: null },
  ]) })
})
