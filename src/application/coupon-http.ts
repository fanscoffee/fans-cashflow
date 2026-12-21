import { NextResponse } from "next/server"
import { CapabilityDeniedError } from "@/core/capabilities"
import { CouponError, type CouponCapability } from "@/modules/coupons"
import { requireCouponCapability } from "./customer-capabilities"

export function couponErrorResponse(error: unknown, fallback: string) {
  if (error instanceof CapabilityDeniedError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
  }
  if (error instanceof CouponError) {
    // Preserve the existing domain error body for these endpoints.
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  return NextResponse.json({ error: fallback }, { status: 500 })
}

/** After withAuth, before parsing input or touching persistence. */
export function couponUnavailableResponse(capability: CouponCapability = "coupons.access") {
  try {
    requireCouponCapability(capability)
    return null
  } catch (error) {
    return couponErrorResponse(error, "No se pudo comprobar la disponibilidad de cupones")
  }
}
