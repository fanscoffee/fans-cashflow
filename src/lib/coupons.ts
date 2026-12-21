import { randomBytes } from "node:crypto"
export { COUPON_VALIDITY_DAYS, expireCouponAt, normalizeCouponCode } from "@/modules/coupons"

const COUPON_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

function readPositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function getCouponDiscountPercentage() {
  return Math.min(readPositiveInteger(process.env.COUPON_DISCOUNT_PERCENTAGE, 10), 100)
}

export function generateCouponCode() {
  return Array.from(randomBytes(4), (byte) => COUPON_CODE_ALPHABET[byte % COUPON_CODE_ALPHABET.length]).join("")
}
