import { describe, expect, it } from "vitest"
import { employeeTeamForRole, employeeTeamRole, employeeTeamSchema, employeeTeams, employeeTeamsSchema, hasEmployeeProfile } from "../employee-team"
import { employeeTeamUserWhere, employeeUserWhere } from "../employee-team-queries"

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

describe("explicit scheduling memberships preserve legacy behavior and access roles", () => {
  it.each([
    ["EMPLOYEE", ["COFFEE_SHOP"]], ["EMPLEADO", ["COFFEE_SHOP"]],
    ["BAKERY", ["BAKERY"]], ["OBRADOR", ["BAKERY"]],
  ])("keeps the existing team for an unconfigured %s profile", (role, expected) => {
    expect(employeeTeams(role as string, [])).toEqual(expected)
    expect(employeeTeams(role as string)).toEqual(expected)
  })
  it.each(["EMPLOYEE", "BAKERY"])("allows a %s account to participate in both schedules without a new role", (role) => {
    expect(employeeTeams(role, ["COFFEE_SHOP", "BAKERY"])).toEqual(["COFFEE_SHOP", "BAKERY"])
  })
  it("uses explicit teams instead of silently restoring the role's original team", () => {
    expect(employeeTeams("EMPLOYEE", ["BAKERY"])).toEqual(["BAKERY"])
    expect(employeeTeams("BAKERY", ["COFFEE_SHOP"])).toEqual(["COFFEE_SHOP"])
  })
  it.each(["ADMIN", "PARTNER", "unknown", undefined])("never grants scheduling membership to a non-worker %s by configuration alone", (role) => {
    expect(employeeTeams(role, ["COFFEE_SHOP", "BAKERY"])).toEqual([])
  })
  it.each([[], ["BAKERY", "BAKERY"], ["COFFEE_SHOP", "BAKERY", "BAKERY"], ["ADMIN"], null].map((teams) => ({ teams })))("rejects invalid submitted memberships: $teams", ({ teams }) => {
    expect(employeeTeamsSchema.safeParse(teams).success).toBe(false)
  })
  it.each(["COFFEE_SHOP", "BAKERY"] as const)("builds the %s roster with explicit membership or a legacy fallback, never all workers indiscriminately", (team) => {
    const filter = employeeTeamUserWhere(team)
    expect(filter).toEqual({
      role: { in: ["EMPLOYEE", "BAKERY"] }, authVersion: { gte: 0 },
      OR: [
        { employeeProfile: { is: { teams: { has: team } } } },
        { role: team === "BAKERY" ? "BAKERY" : "EMPLOYEE", OR: [
          { employeeProfile: { is: null } }, { employeeProfile: { is: { teams: { isEmpty: true } } } },
        ] },
      ],
    })
    expect(employeeUserWhere(false)).toEqual({ role: { in: ["EMPLOYEE", "BAKERY"] } })
    expect(employeeUserWhere()).toEqual({ role: { in: ["EMPLOYEE", "BAKERY"] }, authVersion: { gte: 0 } })
  })
})
