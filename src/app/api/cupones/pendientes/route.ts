import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { createApplicationCoupons } from "@/application/coupons"
import { couponErrorResponse, couponUnavailableResponse } from "@/application/coupon-http"

export const GET = withAuth(async (_req, session) => {
  const unavailable = couponUnavailableResponse()
  if (unavailable) return unavailable
  try {
    const canManage = hasAnyRole(session.user.role, [UserRole.ADMIN, UserRole.PARTNER])
    return NextResponse.json(await createApplicationCoupons().pending(canManage))
  } catch (error) {
    return couponErrorResponse(error, "No se pudieron consultar los cupones")
  }
})
