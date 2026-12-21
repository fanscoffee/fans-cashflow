import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

const state = vi.hoisted(() => ({ enabled: false, issue: false, share: false, redeem: false }))
vi.mock("@/application/customer-capabilities", async () => {
  const { CapabilityDeniedError } = await import("@/core/capabilities")
  const allowed = (capability = "coupons.access") => state.enabled && (
    capability === "coupons.access" || state[capability.split(".")[1] as "issue" | "share" | "redeem"]
  )
  return {
    isCouponCapabilityEnabled: allowed,
    requireCouponCapability: (capability: string) => {
      if (!allowed(capability)) throw new CapabilityDeniedError(capability)
    },
  }
})
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coupon: {
      findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(),
      updateMany: vi.fn(), update: vi.fn(), create: vi.fn(),
    },
    order: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(),
  },
}))

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { POST as verify } from "@/app/api/cupones/validar/route"
import { POST as redeem } from "@/app/api/cupones/canjear/route"
import { POST as share } from "@/app/api/cupones/[couponId]/compartir/route"
import { GET as pending } from "@/app/api/cupones/pendientes/route"
import { GET as orders } from "@/app/api/encargos/route"
import { GET as upcoming } from "@/app/api/encargos/upcoming/route"
import { PATCH as deliver, DELETE as deleteOrder } from "@/app/api/encargos/[orderId]/route"
import { scheduleCouponForOrder } from "@/lib/coupon-automation"

const request = () => new Request("http://localhost/api/cupones?customerId=other", {
  method: "POST", body: "invalid JSON", headers: { "Content-Type": "application/json" },
}) as NextRequest
const context = { params: Promise.resolve({ couponId: "c1", orderId: "o1" }) }
const couponOperations = [verify, redeem, share, pending]

describe("server enforcement of contracted coupon capabilities", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(state, { enabled: false, issue: false, share: false, redeem: false })
    vi.mocked(auth).mockResolvedValue({ user: { id: "manager", role: "ADMIN" } } as any)
  })
  it("authenticates before evaluating commercial access", async () => {
    vi.mocked(auth).mockResolvedValue(null as any)
    for (const operation of couponOperations) expect((await operation(request(), context)).status).toBe(401)
  })
  it("rejects all four endpoints before input parsing or queries, even for an administrator", async () => {
    for (const operation of couponOperations) {
      const response = await operation(request(), context)
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ code: "CAPABILITY_NOT_AVAILABLE" })
    }
    for (const method of Object.values(prisma.coupon)) expect(method).not.toHaveBeenCalled()
  })
  it("checks share/redeem sub-capabilities independently of module access", async () => {
    state.enabled = true
    expect((await share(request(), context)).status).toBe(403)
    expect((await redeem(request(), context)).status).toBe(403)
    expect(prisma.coupon.findUnique).not.toHaveBeenCalled()
  })
  it("does not include coupon data in either order query when disabled", async () => {
    vi.mocked(prisma.order.findMany).mockResolvedValue([])
    await orders(new Request("http://localhost/api/encargos") as NextRequest)
    await upcoming(new Request("http://localhost/api/encargos/upcoming") as NextRequest)
    for (const [query] of vi.mocked(prisma.order.findMany).mock.calls) {
      expect(query?.include).not.toHaveProperty("coupon")
    }
  })
  it("delivers an order without issuing, querying or deleting a coupon", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({ id: "o1", isDelivered: false } as any)
    vi.mocked(prisma.order.update).mockResolvedValue({ id: "o1", isDelivered: true } as any)
    const response = await deliver(new Request("http://localhost/api/encargos/o1", {
      method: "PATCH", body: JSON.stringify({ isDelivered: true }),
    }) as NextRequest, context)
    expect(response.status).toBe(200)
    expect(prisma.order.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ isDelivered: true }),
      include: { createdBy: { select: { name: true, email: true } } },
    }))
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(prisma.coupon.create).not.toHaveBeenCalled()
  })
  it("also prevents the legacy issuing facade from writing outside the route", async () => {
    await expect(scheduleCouponForOrder(prisma as any, { orderId: "o1", deliveredAt: new Date() })).resolves.toBeNull()
    expect(prisma.coupon.findUnique).not.toHaveBeenCalled()
  })
  it("protects retained coupon data from the order deletion cascade", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({ id: "o1" } as any)
    vi.mocked(prisma.coupon.count).mockResolvedValue(1)
    expect((await deleteOrder(request(), context)).status).toBe(409)
    expect(prisma.order.delete).not.toHaveBeenCalled()
  })
  it("allows unrelated orders to be deleted without removing retained data", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({ id: "o1" } as any)
    vi.mocked(prisma.coupon.count).mockResolvedValue(0)
    vi.mocked(prisma.order.delete).mockResolvedValue({ id: "o1" } as any)
    expect((await deleteOrder(request(), context)).status).toBe(200)
  })
  it("retains normal lookup when reactivated without creating/backfilling any coupon", async () => {
    state.enabled = true
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue(null)
    const response = await verify(new Request("http://localhost/api/cupones/validar", {
      method: "POST", body: JSON.stringify({ code: "TEST" }),
    }) as NextRequest, context)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ status: "NOT_FOUND" })
    expect(prisma.coupon.create).not.toHaveBeenCalled()
  })
})
