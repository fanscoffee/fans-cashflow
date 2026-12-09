import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { createExpense, createExpenseSchema, requirePaymentFunction } from "@/lib/payments"
import { paymentErrorResponse } from "@/lib/payments-http"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import { CurrentExpenseStatus, ExpenseReceiptType, PaymentFunction, UserRole } from "@/lib/database-enums"
import { expenseReceiptLabel } from "@/lib/expense-receipts"
import { hasAnyRole } from "@/lib/roles"

export const GET = withAuth(async (req, session) => {
  if (!hasAnyRole(session.user.role, [UserRole.ADMIN, UserRole.PARTNER])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  try {
    await requirePaymentFunction(session.user.id, PaymentFunction.REQUEST, undefined, session.user.role)
    const { searchParams } = new URL(req.url)
    const where: Prisma.CurrentExpenseWhereInput = { status: { not: CurrentExpenseStatus.VOID } }
    const listOptions = {
      where,
      include: {
        category: true,
        creditor: { select: { id: true, code: true, name: true } },
        requester: { select: { id: true, name: true, email: true } },
        authorizer: { select: { id: true, name: true, email: true } },
        shift: { select: { id: true, date: true, shift: true } },
        applications: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    } satisfies Prisma.CurrentExpenseFindManyArgs

    // Keep the array response for callers that don't request pagination or filtering.
    if (!["page", "pageSize", "month", "search"].some((param) => searchParams.has(param))) {
      return NextResponse.json(await prisma.currentExpense.findMany({ ...listOptions, take: 500 }))
    }

    const month = searchParams.get("month")
    if (month) {
      if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        return NextResponse.json({ error: "Mes no válido. Usa el formato AAAA-MM." }, { status: 400 })
      }
      const start = new Date(`${month}-01T00:00:00Z`)
      const end = new Date(start)
      end.setUTCMonth(end.getUTCMonth() + 1)
      where.accrualDate = { gte: start, lt: end }
    }

    const search = searchParams.get("search")?.trim()
    if (search) {
      const text = { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const
      const lowerSearch = search.toLowerCase()
      const receipts = Object.values(ExpenseReceiptType).filter((type) =>
        expenseReceiptLabel(type).toLowerCase().includes(lowerSearch),
      )
      where.OR = [
        { concept: text },
        { category: { name: text } },
        { category: { code: text } },
        { creditor: { name: text } },
        { requester: { name: text } },
        { requester: { email: text, OR: [{ name: null }, { name: "" }] } },
        { shift: { shift: text } },
        { receipt: { in: receipts } },
      ]
    }

    const requestedPage = Number(searchParams.get("page") ?? 1)
    const requestedPageSize = Number(searchParams.get("pageSize") ?? 20)
    const pageSize = Number.isSafeInteger(requestedPageSize) ? Math.min(100, Math.max(1, requestedPageSize)) : 20
    const result = await prisma.$transaction(async (tx) => {
      const total = await tx.currentExpense.count({ where })
      const lastPage = Math.max(1, Math.ceil(total / pageSize))
      const page = Number.isSafeInteger(requestedPage) ? Math.min(lastPage, Math.max(1, requestedPage)) : 1
      const expenses = await tx.currentExpense.findMany({ ...listOptions, skip: (page - 1) * pageSize, take: pageSize })
      return { expenses, total, page, pageSize }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
    return NextResponse.json(result)
  } catch (error) {
    return paymentErrorResponse(error)
  }
})

export const POST = withAuth(async (req, session) => {
  try {
    const input = createExpenseSchema.parse(await req.json())
    await requirePaymentFunction(session.user.id, PaymentFunction.REQUEST, input.entity, session.user.role)
    const expense = await createExpense({ id: session.user.id, role: session.user.role }, input)
    return NextResponse.json(expense, { status: 201 })
  } catch (error) {
    return paymentErrorResponse(error)
  }
})
