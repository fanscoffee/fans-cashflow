import { describe, expect, it } from "vitest"
import { getCustomerCapabilities, resolveApplicationCapabilities, type ApplicationModule } from "../customer-capabilities"
import { moduleCatalog } from "../module-catalog"

const modules = Object.keys(moduleCatalog) as ApplicationModule[]

describe("Fans commercial composition", () => {
  it("preserves all existing capabilities by default", () => {
    const current = getCustomerCapabilities()
    for (const definition of Object.values(moduleCatalog)) {
      for (const capability of definition.capabilities) expect(current.has(capability)).toBe(true)
    }
  })
  it("permits disabling the pilot but not unprotected legacy modules", () => {
    const access = resolveApplicationCapabilities({
      customerId: "trial", modules: modules.filter((id) => id !== "coupons"),
    })
    expect(access.has("coupons.access")).toBe(false)
    expect(() => resolveApplicationCapabilities({
      customerId: "trial", modules: modules.filter((id) => id !== "accounting"),
    })).toThrow("todavía no admite")
  })
  it("does not accept an unknown installation customer", () => {
    expect(() => getCustomerCapabilities("untrusted-input")).toThrow("desconocido")
  })
  it("does not advertise the retired payments module as a commercial capability", () => {
    expect(moduleCatalog).not.toHaveProperty("payments")
    expect(getCustomerCapabilities().capabilities).not.toContain("payments.access")
  })
})
