import { describe, expect, it } from "vitest"
import { CapabilityDeniedError, resolveCapabilities } from ".."

const catalog = {
  orders: { requires: [], capabilities: ["orders.read"] },
  coupons: { requires: ["orders"], capabilities: ["coupons.read", "coupons.redeem"] },
} as const

describe("customer capabilities", () => {
  it("isolates grants by customer without inferring them from users", () => {
    const a = resolveCapabilities(catalog, { customerId: "a", modules: ["orders", "coupons"] })
    const b = resolveCapabilities(catalog, { customerId: "b", modules: ["orders"] })
    expect(a.has("coupons.redeem")).toBe(true)
    expect(b.has("coupons.redeem")).toBe(false)
    expect(() => b.require("coupons.redeem")).toThrow(CapabilityDeniedError)
  })
  it("supports capability subsets without enabling missing modules", () => {
    const access = resolveCapabilities(catalog, {
      customerId: "a", modules: ["orders", "coupons"], capabilities: ["coupons.read"],
    })
    expect(access.has("coupons.read")).toBe(true)
    expect(access.has("coupons.redeem")).toBe(false)
    expect(() => resolveCapabilities(catalog, {
      customerId: "a", modules: ["orders"], capabilities: ["coupons.read"],
    })).toThrow("Capacidad no concedida")
  })
  it("rejects missing prerequisites, unknown modules/capabilities and cycles", () => {
    expect(() => resolveCapabilities(catalog, { customerId: "a", modules: ["coupons"] })).toThrow("requiere orders")
    expect(() => resolveCapabilities(catalog, { customerId: "a", modules: ["unknown"] } as any)).toThrow("desconocido")
    expect(() => resolveCapabilities(catalog, {
      customerId: "a", modules: ["orders"], capabilities: ["unknown"],
    } as any)).toThrow("Capacidad no concedida")
    expect(() => resolveCapabilities({
      a: { requires: ["b"], capabilities: [] }, b: { requires: ["a"], capabilities: [] },
    }, { customerId: "a", modules: ["a", "b"] })).toThrow("circular")
  })
  it("copies the grant instead of trusting subsequent mutation", () => {
    const modules: ("orders" | "coupons")[] = ["orders"]
    const access = resolveCapabilities(catalog, { customerId: "a", modules })
    modules.push("coupons")
    expect(access.has("coupons.read")).toBe(false)
    expect(Object.isFrozen(access.modules)).toBe(true)
  })
})
