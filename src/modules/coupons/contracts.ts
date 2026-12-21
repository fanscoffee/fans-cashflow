export type CouponSendStatus = "PENDING" | "SENDING" | "SENT" | "FAILED"
export type CouponCapability = "coupons.access" | "coupons.issue" | "coupons.share" | "coupons.redeem"

export interface CouponRedeemer {
  name: string | null
  email: string
  role: string
}

/** Read model supplied by the host, not an import of its Order entity. */
export interface CouponOrderDetails {
  id: string
  clientName: string
  clientPhone: string
  deliveryDate: Date
  deliveryLocation: string | null
  comment: string | null
  isPaid: boolean
  isDelivered: boolean
  deliveredAt: Date | null
  createdAt: Date
}

export interface CouponDetails {
  code: string
  clientName: string
  discountPercentage: number
  sentAt: Date | null
  expiresAt: Date | null
  usedAt: Date | null
  usedBy: CouponRedeemer | null
  order: CouponOrderDetails
}

export interface CouponSummary extends CouponDetails {
  sentAt: Date
  expiresAt: Date
}

export interface CouponLookupRecord {
  code: string
  discountPercentage: number
  sendStatus: CouponSendStatus
  sentAt: Date | null
  expiresAt: Date | null
  usedAt: Date | null
  usedBy?: CouponRedeemer | null
  order: CouponOrderDetails
}

export type CouponLookupStatus = "VALID" | "NOT_FOUND" | "USED" | "EXPIRED" | "PENDING"
export type CouponLookupResult =
  | { valid: true; status: "VALID"; message: string; coupon: CouponSummary }
  | { valid: false; status: "USED" | "EXPIRED"; message: string; coupon: CouponDetails }
  | { valid: false; status: "NOT_FOUND" | "PENDING"; message: string }

export interface IssuedCoupon {
  id: string
  sendStatus: CouponSendStatus
  sentAt: Date | null
  usedAt: Date | null
}

export interface ShareableCoupon extends IssuedCoupon {
  expiresAt: Date | null
  order: { isDelivered: boolean }
}

export interface PendingCoupon {
  id: string
  code: string
  discountPercentage: number
  scheduledFor: Date
  sendStatus: CouponSendStatus
  lastError: string | null
  clientName: string
  clientPhone: string
}

export interface CouponRepository {
  findByCode(code: string): Promise<CouponLookupRecord | null>
  /** Atomic compare-and-set: SENT, unused, expiresAt > now. */
  redeemIfActive(code: string, userId: string, now: Date): Promise<boolean>
  findForSharing(id: string): Promise<ShareableCoupon | null>
  /** Atomic compare-and-set: unused and PENDING/SENDING/FAILED. */
  activateIfShareable(id: string, sentAt: Date, expiresAt: Date): Promise<boolean>
  countPending(): Promise<number>
  listPending(): Promise<PendingCoupon[]>
  findByOrder(orderId: string): Promise<IssuedCoupon | null>
  codeExists(code: string): Promise<boolean>
  reschedule(id: string, deliveredAt: Date): Promise<IssuedCoupon>
  create(input: { code: string; orderId: string; discountPercentage: number; scheduledFor: Date }): Promise<IssuedCoupon>
}

export interface CouponModuleOptions {
  repository: CouponRepository
  requireCapability: (capability: CouponCapability) => void
  generateCode: () => string
  discountPercentage: number
  now?: () => Date
}
