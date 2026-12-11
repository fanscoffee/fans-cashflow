import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { deleteCurrentExpense, updateCurrentExpense, updateExpenseSchema } from "@/lib/payments"
import { paymentErrorResponse } from "@/lib/payments-http"

export const PATCH = withAuth(async (req, session, context) => {
  try {
    const { id } = await context.params
    const input = updateExpenseSchema.parse(await req.json().catch(() => null))
    const expense = await updateCurrentExpense({ id: session.user.id, role: session.user.role }, id, input)
    return NextResponse.json(expense)
  } catch (error) {
    return paymentErrorResponse(error)
  }
})

export const DELETE = withAuth(async (_req, session, context) => {
  try {
    const { id } = await context.params
    const expense = await deleteCurrentExpense({ id: session.user.id, role: session.user.role }, id)
    return NextResponse.json({ ok: true, expense })
  } catch (error) {
    return paymentErrorResponse(error)
  }
})
