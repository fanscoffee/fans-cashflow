import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { paymentErrorResponse } from "@/lib/payments-http"
import { requirePaymentFunction } from "@/lib/payments"
import { parseEntity } from "@/lib/payments-http"
import { PaymentFunction } from "@/lib/database-enums"
import { getFirstSearchParam } from "@/lib/request-params"

export const GET = withAuth(async (req, session) => {
  try {
    const searchParams = new URL(req.url).searchParams
    const entity = parseEntity(getFirstSearchParam(searchParams, "entity", "entidad"))
    await requirePaymentFunction(session.user.id, PaymentFunction.EXECUTE, entity, session.user.role)
    return NextResponse.json({ invoices: [], expenses: [] })
  } catch (error) {
    return paymentErrorResponse(error)
  }
})
