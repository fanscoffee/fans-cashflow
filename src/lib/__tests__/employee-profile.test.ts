import { describe, expect, it } from "vitest"
import { accruedVacationDays, canManageEmployees, canReadEmployee, employeeDateSchema, employeeToday, vacationBalance } from "../employee-profile"

describe("employee profile rules", () => {
  it.each([
    ["2020-01-01", 2026, "2026-12-31", 30],
    ["2020-01-01", 2024, "2024-12-31", 30],
    ["2026-01-01", 2026, "2026-01-31", 2.5],
    ["2026-02-15", 2026, "2026-02-28", 1.25],
    ["2024-02-15", 2024, "2024-02-29", 1.29],
    ["2026-01-15", 2026, "2026-01-31", 1.37],
    ["2026-07-01", 2026, "2026-12-31", 15],
    ["2026-07-01", 2026, "2026-06-30", 0],
    ["2027-01-01", 2026, "2026-12-31", 0],
    ["2020-01-01", 2026, "2027-04-01", 30],
  ])("accrues by real calendar month days: %s %i through %s", (start, year, asOf, expected) => {
    expect(accruedVacationDays(start, year, asOf)).toBe(expected)
  })

  it("counts natural days, separates taken from reserved and does not invent carryover", () => {
    const balance = vacationBalance("2020-01-01", 2026, "2026-06-30", [
      { startsOn: "2026-01-01", endsOn: "2026-01-05" },
      { startsOn: "2026-07-01", endsOn: "2026-07-10" },
    ])
    expect(balance).toEqual({ earned: 15, annual: 30, taken: 5, reserved: 10, available: 0, annualRemaining: 15 })
  })

  it("splits a cross-year holiday period instead of charging it twice", () => {
    const periods = [{ startsOn: "2026-12-29", endsOn: "2027-01-05" }]
    expect(vacationBalance("2020-01-01", 2026, "2026-12-31", periods).taken).toBe(3)
    expect(vacationBalance("2020-01-01", 2027, "2027-01-31", periods).taken).toBe(5)
  })

  it("shows overdrawn accrual honestly instead of silently clamping it to zero", () => {
    expect(vacationBalance("2026-01-01", 2026, "2026-01-31", [{ startsOn: "2026-01-01", endsOn: "2026-01-05" }]).available).toBe(-2.5)
  })

  it("uses the Madrid date at midnight and rejects impossible dates", () => {
    expect(employeeToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01")
    expect(employeeDateSchema.safeParse("2026-02-30").success).toBe(false)
    expect(employeeDateSchema.safeParse("2024-02-29").success).toBe(true)
  })

  it.each(["ADMIN", "PARTNER", "SOCIO"])("allows managers but not employee writes: %s", (role) => {
    expect(canManageEmployees(role)).toBe(true)
    expect(canReadEmployee({ id: "manager", role }, "someone-else")).toBe(true)
  })
  it.each(["EMPLOYEE", "EMPLEADO"])("restricts %s to their own profile", (role) => {
    expect(canManageEmployees(role)).toBe(false)
    expect(canReadEmployee({ id: "me", role }, "me")).toBe(true)
    expect(canReadEmployee({ id: "me", role }, "another")).toBe(false)
  })
  it.each(["BAKERY", "OBRADOR", "unknown"])("does not grant employee access just for having a session: %s", (role) => {
    expect(canReadEmployee({ id: "me", role }, "me")).toBe(false)
  })
})
