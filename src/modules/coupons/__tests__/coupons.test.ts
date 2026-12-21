import { describe, expect, it, vi } from "vitest"
import { createCouponModule, CouponError, type CouponOrderDetails, type CouponRepository } from ".."
import { createMemoryCouponRepository } from "../../../../fixtures/coupons-consumer/memory-repository"
import { runCouponScenario } from "../../../../fixtures/coupons-consumer/main"

const now = new Date("2026-12-01T10:00:00Z")
function setup() {
  const order: CouponOrderDetails = {
    id: "o1", clientName: "Cliente de prueba", clientPhone: "", deliveryDate: now,
    deliveryLocation: null, comment: null, isPaid: false, isDelivered: true,
    deliveredAt: now, createdAt: now,
  }
  const memory = createMemoryCouponRepository(new Map([[order.id, order]]))
  const requireCapability = vi.fn()
  const service = createCouponModule({
    repository: memory.repository, requireCapability, generateCode: () => "TEST",
    discountPercentage: 10, now: () => now,
  })
  return { ...memory, service, requireCapability, order }
}

describe("coupon public contract", () => {
  it("runs a complete lifecycle through an independent consumer", async () => {
    expect(await runCouponScenario()).toEqual({
      issued: true, activated: true, singleRedemption: true,
    })
  })
  it("rejects every operation before persistence when not entitled", async () => {
    const repository = new Proxy({}, {
      get: () => vi.fn(() => { throw new Error("Repository must not be used") }),
    }) as CouponRepository
    const denied = new Error("No disponible")
    const service = createCouponModule({
      repository, generateCode: () => "TEST", discountPercentage: 10,
      requireCapability: () => { throw denied },
    })
    for (const operation of [
      () => service.lookup("TEST"), () => service.redeem("TEST", "actor"),
      () => service.share("c1", true), () => service.pending(true),
      () => service.issueForOrder({ orderId: "o1", deliveredAt: now }),
    ]) await expect(operation()).rejects.toBe(denied)
  })
  it("preserves privacy and requires management permission for sharing", async () => {
    const { service, repository } = setup()
    await service.issueForOrder({ orderId: "o1", deliveredAt: now })
    const list = vi.spyOn(repository, "listPending")
    expect(await service.pending(false)).toEqual({ canManageCoupons: false, count: 1, coupons: [] })
    expect(list).not.toHaveBeenCalled()
    await expect(service.share("coupon-1", false)).rejects.toMatchObject({ status: 403 })
    await expect(service.share("missing", true)).rejects.toMatchObject({ status: 404 })
  })
  it("retains activation dates on repeat sharing and expires exactly at the boundary", async () => {
    const { service } = setup()
    await service.issueForOrder({ orderId: "o1", deliveredAt: now })
    const shared = await service.share("coupon-1", true)
    expect(await service.share("coupon-1", true)).toEqual(shared)
    expect((await service.lookup("TEST", shared.expiresAt)).status).toBe("EXPIRED")
    expect((await service.lookup("TEST", new Date(shared.expiresAt.getTime() - 1))).status).toBe("VALID")
  })
  it("reuses an issued coupon, reschedules only inactive ones, and never resets use", async () => {
    const { service, rows } = setup()
    const first = await service.issueForOrder({ orderId: "o1", deliveredAt: now })
    await service.issueForOrder({ orderId: "o1", deliveredAt: new Date(now.getTime() + 1000) })
    expect(rows.size).toBe(1)
    expect(rows.get(first.id)?.scheduledFor.getTime()).toBe(now.getTime() + 1000)
    await service.share(first.id, true)
    await service.redeem("TEST", "actor")
    await service.issueForOrder({ orderId: "o1", deliveredAt: now })
    expect((await service.lookup("TEST")).status).toBe("USED")
  })
  it("refuses activation for undelivered orders and reports conditional-write conflicts", async () => {
    const { service, order, repository } = setup()
    await service.issueForOrder({ orderId: "o1", deliveredAt: now })
    order.isDelivered = false
    await expect(service.share("coupon-1", true)).rejects.toMatchObject({ status: 409, code: "NOT_DELIVERED" })
    order.isDelivered = true
    vi.spyOn(repository, "activateIfShareable").mockResolvedValue(false)
    await expect(service.share("coupon-1", true)).rejects.toBeInstanceOf(CouponError)
  })
  it("keeps the existing finite code-generation attempts and validates configuration", async () => {
    const { repository } = setup()
    vi.spyOn(repository, "codeExists").mockResolvedValue(true)
    const generateCode = vi.fn(() => "TEST")
    const service = createCouponModule({ repository, generateCode, discountPercentage: 10, requireCapability: () => {} })
    await expect(service.issueForOrder({ orderId: "o1", deliveredAt: now })).rejects.toThrow("código de cupón único")
    expect(generateCode).toHaveBeenCalledTimes(10)
    expect(() => createCouponModule({
      repository, generateCode, discountPercentage: 0, requireCapability: () => {},
    })).toThrow("descuento")
  })
})
