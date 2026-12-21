import type { ModuleDefinition } from "@/core/capabilities"

// Only coupons has end-to-end commercial enforcement in this migration.
export const moduleCatalog = {
  "cash-operations": { requires: [], capabilities: ["cash-operations.access"], migrated: false },
  catalog: { requires: [], capabilities: ["catalog.access"], migrated: false },
  receipts: { requires: ["catalog"], capabilities: ["receipts.access"], migrated: false },
  "physical-inventory": { requires: ["catalog", "receipts"], capabilities: ["physical-inventory.access"], migrated: false },
  production: { requires: ["catalog"], capabilities: ["production.access"], migrated: false },
  invoices: { requires: ["catalog"], capabilities: ["invoices.access"], migrated: false },
  accounting: { requires: [], capabilities: ["accounting.access"], migrated: false },
  payments: { requires: [], capabilities: ["payments.access"], migrated: false },
  orders: { requires: [], capabilities: ["orders.access"], migrated: false },
  coupons: {
    requires: ["orders"],
    capabilities: ["coupons.access", "coupons.issue", "coupons.share", "coupons.redeem"],
    migrated: true,
  },
} as const satisfies Record<string, ModuleDefinition & { migrated: boolean }>
