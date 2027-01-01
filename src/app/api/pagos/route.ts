import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { getPaymentDashboard, paymentsModuleRemovedError, requirePaymentFunction } from "@/lib/payments"
import { parseEntity, paymentErrorResponse } from "@/lib/payments-http"
import { PaymentFunction } from "@/lib/database-enums"
import { getFirstSearchParam } from "@/lib/request-params"

export const GET = withAuth(async (req, session) => {
  try {
    const searchParams = new URL(req.url).searchParams
    const entity = parseEntity(getFirstSearchParam(searchParams, "entity", "entidad"))
    // The dashboard contains balances and creditor data, not just public status.
    await requirePaymentFunction(session.user.id, PaymentFunction.REQUEST, entity, session.user.role)
    const dashboard = await getPaymentDashboard(entity)
    return NextResponse.json(dashboard)
  } catch (error) {
    return paymentErrorResponse(error)
  }
})

// Conservar sesión/origen, pero rechazar incluso clientes antiguos antes de leer el cuerpo o la base.
export const POST = withAuth(async () => paymentErrorResponse(paymentsModuleRemovedError()))
