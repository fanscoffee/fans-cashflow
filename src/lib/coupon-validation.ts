// Compatibility facade. New consumers use the module's public API + composition.
import { createApplicationCoupons } from "@/application/coupons"
export type {
  CouponLookupStatus, CouponLookupResult, CouponRedeemer,
  CouponOrderDetails, CouponDetails, CouponSummary,
} from "@/modules/coupons"

export function lookupCoupon(code: string, now = new Date()) {
  return createApplicationCoupons().lookup(code, now)
}

export function redeemCoupon(code: string, userId: string, now = new Date()) {
  return createApplicationCoupons().redeem(code, userId, now)
}
