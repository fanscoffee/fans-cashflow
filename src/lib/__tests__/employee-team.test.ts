import { describe, expect, it } from "vitest"
import { employeeTeamForRole, employeeTeamRole, employeeTeamSchema, hasEmployeeProfile } from "../employee-team"

describe("labor teams are derived from supported roles, not payment entities", () => {
  it.each([
    ["EMPLOYEE", "COFFEE_SHOP"], ["EMPLEADO", "COFFEE_SHOP"],
    ["BAKERY", "BAKERY"], ["OBRADOR", "BAKERY"],
  ] as const)("maps %s to %s without changing account roles", (role, team) => {
    expect(hasEmployeeProfile(role)).toBe(true)
    expect(employeeTeamForRole(role)).toBe(team)
    expect(employeeTeamRole(team)).toBe(team === "BAKERY" ? "BAKERY" : "EMPLOYEE")
  })
  it.each(["ADMIN", "PARTNER", "SOCIO", "GESTORIA", "COFFEE_SHOP", "unknown", undefined])("does not assign a labor profile to %s", (role) => {
    expect(hasEmployeeProfile(role)).toBe(false)
    expect(employeeTeamForRole(role)).toBeUndefined()
  })
  it.each(["ADMIN", "EMPLOYEE", "OBRADOR", "", null])("rejects ambiguous/unsupported team selectors: %s", (team) => {
    expect(employeeTeamSchema.safeParse(team).success).toBe(false)
  })
})
