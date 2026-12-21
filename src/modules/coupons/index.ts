export { createCouponModule, CouponError, COUPON_VALIDITY_DAYS, expireCouponAt, normalizeCouponCode } from "./service"
export type {
  CouponCapability, CouponSendStatus, CouponDetails, CouponSummary, CouponLookupRecord,
  CouponLookupStatus, CouponLookupResult, CouponRedeemer, CouponOrderDetails,
  CouponRepository, CouponModuleOptions, IssuedCoupon, ShareableCoupon, PendingCoupon,
} from "./contracts"
