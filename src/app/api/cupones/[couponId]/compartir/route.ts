import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { createApplicationCoupons } from "@/application/coupons"
import { couponErrorResponse, couponUnavailableResponse } from "@/application/coupon-http"

export const POST = withAuth(async (_req, session, context) => {
  const unavailable = couponUnavailableResponse("coupons.share")
  if (unavailable) return unavailable
  try {
    const { couponId } = await context.params
    const canManage = hasAnyRole(session.user.role, [UserRole.ADMIN, UserRole.PARTNER])
    return NextResponse.json(await createApplicationCoupons().share(couponId, canManage))
  } catch (error) {
    return couponErrorResponse(error, "No se pudo compartir el cupón")
  }
})
