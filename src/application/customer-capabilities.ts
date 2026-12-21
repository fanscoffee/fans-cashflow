import { resolveCapabilities, type CapabilityId, type CustomerGrant, type ModuleId } from "@/core/capabilities"
import { moduleCatalog } from "./module-catalog"

export type ApplicationModule = ModuleId<typeof moduleCatalog>
export type ApplicationCapability = CapabilityId<typeof moduleCatalog>
export type ApplicationGrant = CustomerGrant<ApplicationModule, ApplicationCapability>

// A deployment belongs to ONE customer. Never select this from user input.
const installationCustomerId = "default"
const customerGrants: Readonly<Record<string, ApplicationGrant>> = {
  default: {
    customerId: installationCustomerId,
    modules: Object.keys(moduleCatalog) as ApplicationModule[],
  },
}

export function resolveApplicationCapabilities(grant: ApplicationGrant) {
  const resolved = resolveCapabilities(moduleCatalog, grant)
  for (const [id, definition] of Object.entries(moduleCatalog)) {
    if (!definition.migrated && (
      !resolved.modules.includes(id) ||
      definition.capabilities.some((capability) => !resolved.capabilities.includes(capability))
    )) {
      throw new Error(`El módulo ${id} todavía no admite desactivación`)
    }
  }
  return resolved
}

export function getCustomerCapabilities(customerId = installationCustomerId) {
  const grant = customerGrants[customerId]
  if (!grant || grant.customerId !== customerId) throw new Error("Cliente de instalación desconocido")
  return resolveApplicationCapabilities(grant)
}

export function isCouponCapabilityEnabled(
  capability: "coupons.access" | "coupons.issue" | "coupons.share" | "coupons.redeem" = "coupons.access",
) {
  const access = getCustomerCapabilities()
  return access.has("coupons.access") && access.has(capability)
}

export function requireCouponCapability(
  capability: "coupons.access" | "coupons.issue" | "coupons.share" | "coupons.redeem",
) {
  const access = getCustomerCapabilities()
  access.require("coupons.access")
  access.require(capability)
}
