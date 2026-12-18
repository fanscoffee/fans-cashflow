import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"
import { DELETE, PATCH, POST } from "../route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    shift: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    expense: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn(), aggregate: vi.fn() },
    currentExpense: { aggregate: vi.fn() }, $transaction: vi.fn(), $executeRaw: vi.fn(),
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const context = { params: Promise.resolve({ shiftId: "shift-1" }) }
const input = { expenseId: "expense-1", supplier: "Molino Norte", amount: 25 }
const shift = { status: "ABIERTO", createdById: "employee-1", createdAt: new Date("2026-10-04"), openingFund: 100, closingFund: 90 }

function request(method: string, data = input) {
  return new NextRequest("http://localhost/api/shifts/shift-1/expenses", { method, body: JSON.stringify(data) })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
  db.$transaction.mockImplementation(async (run) => run(db))
  db.shift.findUnique.mockResolvedValue(shift)
  db.expense.findFirst.mockResolvedValue({ id: "expense-1" })
  db.currentExpense.aggregate.mockResolvedValue({ _sum: { amount: 7 } })
})

it("directs new expenses to the payment workflow instead of creating a legacy expense", async () => {
  const response = await POST(request("POST"), context)
  expect(response.status).toBe(410)
  expect((await response.json()).error).toMatch(/módulo de pagos/)
  expect(db.$transaction).not.toHaveBeenCalled()
})

it.each([
  { method: "PATCH", handler: PATCH, operation: db.expense.update, expenses: 25, closingFund: 68, difference: "-22" },
  { method: "DELETE", handler: DELETE, operation: db.expense.delete, expenses: null, closingFund: 93, difference: "3" },
])("$method recalculates the fund and carries the difference to later shifts", async ({ method, handler, operation, expenses, closingFund, difference }) => {
  db.expense.update.mockResolvedValue({ id: "expense-1", supplier: input.supplier, amount: input.amount })
  db.expense.aggregate.mockResolvedValue({ _sum: { amount: expenses } })

  const response = await handler(request(method), context)
  expect(response.status).toBe(200)
  expect(operation).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "expense-1" } }))
  expect(db.expense.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "expense-1", shiftId: "shift-1" } }))
  expect(db.$executeRaw).toHaveBeenCalledBefore(operation)
  expect(db.shift.update).toHaveBeenCalledWith({ where: { id: "shift-1" }, data: { closingFund } })
  const [change] = db.shift.updateMany.mock.calls[0]
  expect(change.where).toEqual({ createdAt: { gt: shift.createdAt } })
  expect(change.data.openingFund.increment.toString()).toBe(difference)
  expect(change.data.closingFund.increment.toString()).toBe(difference)
})

it.each([
  ["PATCH", PATCH, db.expense.update],
  ["DELETE", DELETE, db.expense.delete],
] as const)("%s validates access and the shift's open state before mutating an expense", async (method, handler, operation) => {
  auth.mockResolvedValueOnce({ user: { id: "baker-1", role: "BAKERY" } })
  expect((await handler(request(method), context)).status).toBe(403)
  db.shift.findUnique.mockResolvedValueOnce(null)
  expect((await handler(request(method), context)).status).toBe(404)
  db.shift.findUnique.mockResolvedValueOnce({ ...shift, createdById: "other-employee" })
  expect((await handler(request(method), context)).status).toBe(404)
  db.shift.findUnique.mockResolvedValueOnce({ ...shift, status: "CERRADO" })
  expect((await handler(request(method), context)).status).toBe(409)
  db.expense.findFirst.mockResolvedValueOnce(null)
  expect((await handler(request(method), context)).status).toBe(404)
  expect((await handler(new NextRequest("http://localhost", { method, body: "{}" }), context)).status).toBe(400)
  expect(operation).not.toHaveBeenCalled()
  db.$transaction.mockRejectedValueOnce(new Error("Sin conexión"))
  expect((await handler(request(method), context)).status).toBe(500)
})
