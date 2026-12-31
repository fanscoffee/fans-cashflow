import { afterEach, describe, expect, it, vi } from "vitest"
import { canManagePayroll, canReadPayroll } from "../payroll-access"

describe("payroll access rollout", () => {
  afterEach(() => vi.unstubAllEnvs())
  it("preserves current manager access until the responsible people are confirmed", () => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", "")
    expect(canManagePayroll({ id: "manager", role: "SOCIO" })).toBe(true)
  })
  it("restricts payroll without changing employee ownership or granting access to listed employees", () => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", "restricted")
    vi.stubEnv("PAYROLL_MANAGER_USER_IDS", "hr-manager, worker")
    expect(canManagePayroll({ id: "hr-manager", role: "PARTNER" })).toBe(true)
    expect(canManagePayroll({ id: "admin", role: "ADMIN" })).toBe(false)
    expect(canManagePayroll({ id: "worker", role: "EMPLOYEE" })).toBe(false)
    expect(canReadPayroll({ id: "worker", role: "EMPLOYEE" }, "worker")).toBe(true)
    expect(canReadPayroll({ id: "worker", role: "EMPLOYEE" }, "other")).toBe(false)
  })
  it.each(["restricted", "invalid"])("fails closed with %s and no configured managers", (mode) => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", mode)
    vi.stubEnv("PAYROLL_MANAGER_USER_IDS", "")
    expect(canManagePayroll({ id: "admin", role: "ADMIN" })).toBe(false)
  })
  it.each(["BAKERY", "OBRADOR"])("lets %s read only their own payroll, never manage even when allowlisted", (role) => {
    vi.stubEnv("PAYROLL_ACCESS_MODE", "restricted")
    vi.stubEnv("PAYROLL_MANAGER_USER_IDS", "baker")
    expect(canReadPayroll({ id: "baker", role }, "baker")).toBe(true)
    expect(canReadPayroll({ id: "baker", role }, "worker")).toBe(false)
    expect(canManagePayroll({ id: "baker", role })).toBe(false)
  })
})
