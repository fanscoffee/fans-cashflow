import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { generateCouponCode, getCouponDiscountPercentage } from "@/lib/coupons"
import { createCouponModule } from "@/modules/coupons"
import { requireCouponCapability } from "./customer-capabilities"
import { createCouponPrismaRepository } from "./adapters/coupon-prisma-repository"

export function createApplicationCoupons(db: Pick<Prisma.TransactionClient, "coupon"> = prisma) {
  return createCouponModule({
    repository: createCouponPrismaRepository(db),
    requireCapability: requireCouponCapability,
    generateCode: generateCouponCode,
    discountPercentage: getCouponDiscountPercentage(),
  })
}
