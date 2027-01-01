import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { GET, PATCH } from "../route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    userPaymentAssignment: { findFirst: vi.fn() }, monthlyClose: { findUnique: vi.fn() },
    payment: { findUnique: vi.fn(), updateMany: vi.fn() }, paymentApplication: { aggregate: vi.fn() },
    fundsMovement: { create: vi.fn() }, fundsAccount: { update: vi.fn() }, auditEvent: { create: vi.fn() },
    invoice: { findUnique: vi.fn(), update: vi.fn() }, currentExpense: { findUnique: vi.fn(), update: vi.fn() },
    advance: { findUnique: vi.fn(), update: vi.fn() }, $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const payment = {
  id: "payment-1", entity: "BAKERY", paymentDate: new Date("2026-10-04"), executedById: "employee-1", status: "ORDERED",
  number: 42, totalAmount: new Prisma.Decimal(25), fundsAccountId: "bank",
  fundsMovement: { id: "outflow-1" },
  applications: [
    { invoiceId: "invoice-1" }, { currentExpenseId: "expense-1" }, { advanceId: "advance-1", appliedAmount: new Prisma.Decimal(5) },
    { invoiceId: "missing-invoice" }, { currentExpenseId: "missing-expense" }, { advanceId: "missing-advance" },
    { invoiceId: "legacy" }, { currentExpenseId: "unpaid-expense" },
  ],
}
const context = { params: Promise.resolve({ id: payment.id }) }
const url = "http://localhost/api/pagos/payment-1"
const request = (body = { action: "ANULAR", reason: "Duplicado" }) => new NextRequest(url, { method: "PATCH", body: JSON.stringify(body) })

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } })
  db.payment.findUnique.mockResolvedValue(payment)
  db.payment.updateMany.mockResolvedValue({ count: 1 })
  db.$transaction.mockImplementation(async (run) => run(db))
})

it("returns the payment detail only to a user with execution access", async () => {
  expect(await (await GET(new NextRequest(url), context)).json()).toMatchObject({
    id: payment.id, number: 42, approvals: [], applications: expect.arrayContaining([{ invoiceId: "invoice-1" }]),
  })
  auth.mockResolvedValueOnce({ user: { id: "employee-1", role: "EMPLOYEE" } })
  expect((await GET(new NextRequest(url), context)).status).toBe(403)
  db.payment.findUnique.mockResolvedValueOnce(null)
  expect((await GET(new NextRequest(url), context)).status).toBe(404)
})

it.each(["ORDERED", "VOID", "CLOSED"])("keeps the %s payment detail compatible without querying legacy approvals", async (status) => {
  const detail = {
    ...payment,
    status,
    excessAuthorizedById: "legacy-authorizer",
    excessReason: "Motivo histórico conservado",
    creditor: { id: "creditor-1", name: "Acreedor de prueba" },
    paymentMethod: { id: "method-1", type: "BANK_TRANSFER" },
    fundsAccount: { id: "bank", description: "Cuenta de prueba" },
    executedBy: { id: "employee-1", name: "Ejecutor de prueba", email: "executor@example.test" },
    statementMovement: { id: "statement-1" },
  }
  // Simula un adaptador que no puede resolver la relación retirada; no prueba SQL real.
  db.payment.findUnique.mockImplementationOnce(async (args) => {
    if (args?.include?.approvals) throw new Error("La relación de aprobaciones ya no está disponible")
    return detail
  })

  const response = await GET(new NextRequest(url), context)

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ...JSON.parse(JSON.stringify(detail)), approvals: [] })
  expect(db.payment.findUnique).toHaveBeenCalledExactlyOnceWith({
    where: { id: payment.id },
    include: {
      creditor: true,
      paymentMethod: true,
      fundsAccount: true,
      executedBy: { select: { id: true, name: true, email: true } },
      applications: { include: { invoice: true, expense: true, advance: true } },
      fundsMovement: true,
      statementMovement: true,
    },
  })
  expect(db.$transaction).not.toHaveBeenCalled()
  expect(db.payment.updateMany).not.toHaveBeenCalled()
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})

it("does not consult payment details without a session", async () => {
  auth.mockResolvedValueOnce(null)

  const response = await GET(new NextRequest(url), context)

  expect(response.status).toBe(401)
  expect(db.payment.findUnique).not.toHaveBeenCalled()
})

it("does not hide payment database errors behind an empty approvals response", async () => {
  db.payment.findUnique.mockRejectedValueOnce(new Error("Fallo de lectura"))

  const response = await GET(new NextRequest(url), context)

  expect(response.status).toBe(500)
  expect(await response.json()).toMatchObject({ code: "PAYMENT_ERROR" })
  expect(db.$transaction).not.toHaveBeenCalled()
})

it.each([
  { remaining: 0, invoiceStatus: "PENDIENTE", expenseStatus: "REGISTERED", advanceAmount: "0" },
  { remaining: 5, invoiceStatus: "PARCIAL", expenseStatus: "REGISTERED", advanceAmount: "0" },
  { remaining: 20, invoiceStatus: "PAGADA", expenseStatus: "PAID", advanceAmount: "15" },
])("reverses the payment and recalculates application balances when $remaining remains applied", async ({ remaining, invoiceStatus, expenseStatus, advanceAmount }) => {
  db.payment.findUnique.mockResolvedValueOnce({ ...payment, fundsMovement: remaining ? payment.fundsMovement : null })
    .mockResolvedValueOnce({ ...payment, status: "VOID" })
  db.paymentApplication.aggregate.mockResolvedValue({ _sum: { appliedAmount: remaining } })
  db.invoice.findUnique.mockResolvedValueOnce({ id: "invoice-1", confirmedAmount: 20 }).mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "legacy", confirmedAmount: null })
  db.currentExpense.findUnique.mockResolvedValueOnce({ id: "expense-1", status: "PAID", amount: 20 }).mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: "unpaid-expense", status: "AUTHORIZED", amount: 20 })
  db.advance.findUnique.mockResolvedValueOnce({ id: "advance-1", amount: 10, appliedAmount: new Prisma.Decimal(remaining) }).mockResolvedValueOnce(null)
  const result = await PATCH(request(), context)
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({ id: payment.id, status: "VOID" })
  expect(db.payment.updateMany).toHaveBeenCalledWith({
    where: { id: payment.id, status: "ORDERED", reconciled: false },
    data: { status: "VOID", voidedById: "admin-1", voidedAt: expect.any(Date) },
  })
  expect(db.invoice.update).toHaveBeenCalledOnce()
  expect(db.invoice.update).toHaveBeenCalledWith({ where: { id: "invoice-1" }, data: { paymentStatus: invoiceStatus, paidAmount: new Prisma.Decimal(remaining) } })
  expect(db.currentExpense.update).toHaveBeenCalledOnce()
  expect(db.currentExpense.update).toHaveBeenCalledWith({ where: { id: "expense-1" }, data: { status: expenseStatus } })
  expect(db.advance.update).toHaveBeenCalledWith({
    where: { id: "advance-1" },
    data: { appliedAmount: new Prisma.Decimal(advanceAmount), status: remaining === 20 ? "PAID" : "AUTHORIZED" },
  })
  if (remaining) {
    expect(db.fundsAccount.update).toHaveBeenCalledWith({ where: { id: "bank" }, data: { theoreticalBalance: { increment: payment.totalAmount } } })
  } else expect(db.fundsMovement.create).not.toHaveBeenCalled()
  expect(db.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ action: "PAGO_ANULADO", recordId: payment.id, reason: "Duplicado" }),
  }))
})

it.each([
  [null, 404], [{ ...payment, executedById: "admin-1" }, 409], [{ ...payment, status: "RECONCILED" }, 409],
  [{ ...payment, status: "CLOSED" }, 409], [{ ...payment, status: "VOID" }, 200],
])("does not modify an ineligible or already void payment", async (record, status) => {
  db.payment.findUnique.mockResolvedValue(record)
  expect((await PATCH(request(), context)).status).toBe(status)
  expect(db.$transaction).not.toHaveBeenCalled()
})

it("requires a reason and reports a payment that changes during the transaction", async () => {
  expect((await PATCH(request({ action: "ANULAR", reason: " " }), context)).status).toBe(400)
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  const result = await PATCH(request(), context)
  expect(result.status).toBe(409)
  expect((await result.json()).code).toBe("PAYMENT_STATE_CHANGED")
  expect(db.fundsMovement.create).not.toHaveBeenCalled()
  expect(db.auditEvent.create).not.toHaveBeenCalled()
})
