import { createCouponModule, type CouponOrderDetails } from "../../src/modules/coupons"
import { createMemoryCouponRepository } from "./memory-repository"

/** No Next, Prisma, Auth.js, Fans aliases, environment or commercial payment SDK. */
export async function runCouponScenario() {
  const now = new Date("2026-12-01T10:00:00Z")
  const order: CouponOrderDetails = {
    id: "external-delivery", clientName: "Cliente de prueba", clientPhone: "",
    deliveryDate: now, deliveryLocation: null, comment: null, isPaid: false,
    isDelivered: true, deliveredAt: now, createdAt: now,
  }
  const { repository } = createMemoryCouponRepository(new Map([[order.id, order]]))
  const coupons = createCouponModule({
    repository,
    requireCapability: () => { /* This independent host grants all coupon capabilities. */ },
    generateCode: () => "DEMO",
    discountPercentage: 10,
    now: () => now,
  })
  const issued = await coupons.issueForOrder({ orderId: order.id, deliveredAt: now })
  if ((await coupons.lookup(" demo ")).status !== "PENDING") throw new Error("Debe empezar pendiente")
  await coupons.share(issued.id, true)
  if (!(await coupons.lookup("DEMO")).valid) throw new Error("Debe activarse al compartir")
  const results = await Promise.all([coupons.redeem("DEMO", "actor-1"), coupons.redeem("DEMO", "actor-2")])
  if (results.filter((result) => result.status === "REDEEMED").length !== 1) throw new Error("Canje duplicado")
  if ((await coupons.lookup("DEMO")).status !== "USED") throw new Error("Debe conservar el uso")
  return { issued: true, activated: true, singleRedemption: true }
}
