import type { Prisma } from "@/generated/prisma/client"
import { createApplicationCoupons } from "@/application/coupons"
import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"

export function scheduleCouponForOrder(
  tx: Prisma.TransactionClient,
  input: { orderId: string; deliveredAt: Date },
) {
  // Optional integration: delivering an order must work without the incentive.
  if (!isCouponCapabilityEnabled("coupons.issue")) return Promise.resolve(null)
  return createApplicationCoupons(tx).issueForOrder(input)
}
