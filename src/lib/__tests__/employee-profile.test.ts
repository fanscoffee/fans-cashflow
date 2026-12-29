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
    expect(balance).toEqual({ vacationEarned: 15, vacationAnnual: 30, holidayEarned: 0, earned: 15, annual: 30, taken: 5, reserved: 10, available: 0, annualRemaining: 15 })
  })

  it("splits a cross-year holiday period instead of charging it twice", () => {
    const periods = [{ startsOn: "2026-12-29", endsOn: "2027-01-05" }]
    expect(vacationBalance("2020-01-01", 2026, "2026-12-31", periods).taken).toBe(3)
    expect(vacationBalance("2020-01-01", 2027, "2027-01-31", periods).taken).toBe(5)
  })

  it("shows overdrawn accrual honestly instead of silently clamping it to zero", () => {
    expect(vacationBalance("2026-01-01", 2026, "2026-01-31", [{ startsOn: "2026-01-01", endsOn: "2026-01-05" }]).available).toBe(-2.5)
  })

  it("adds one rest day per worked holiday outside the 30-day vacation cap", () => {
    const balance = vacationBalance("2020-01-01", 2026, "2026-12-31", [], [
      { date: "2026-01-06", worked: true, holiday: true },
      { date: new Date("2026-04-03T00:00:00Z"), worked: true, holiday: true },
    ])
    expect(balance).toEqual({ vacationEarned: 30, vacationAnnual: 30, holidayEarned: 2, earned: 32, annual: 32, taken: 0, reserved: 0, available: 32, annualRemaining: 32 })
  })

  it("includes worked holidays in today's accrual and the forecast, without anticipating future holidays", () => {
    const balance = vacationBalance("2026-01-01", 2026, "2026-01-31", [], [
      { date: "2026-01-06", worked: true, holiday: true },
      { date: "2026-12-25", worked: true, holiday: true },
    ])
    expect(balance).toMatchObject({ vacationEarned: 2.5, holidayEarned: 1, earned: 3.5, annual: 31, available: 3.5 })
  })

  it.each([
    { date: "2026-01-06", worked: false, holiday: true },
    { date: "2026-01-06", worked: true, holiday: false },
    { date: "2025-12-25", worked: true, holiday: true },
    { date: "2027-01-06", worked: true, holiday: true },
    { date: "2026-12-25", worked: true, holiday: true },
  ])("does not grant compensation for an ineligible day: %o", (day) => {
    expect(vacationBalance("2026-01-01", 2026, "2026-06-30", [], [day]).holidayEarned).toBe(0)
  })

  it("does not count dates before employment or twice when the same date occurs more than once", () => {
    const balance = vacationBalance("2026-02-01", 2026, "2026-12-31", [], [
      { date: "2026-01-06", worked: true, holiday: true },
      { date: "2026-04-03", worked: true, holiday: true },
      { date: "2026-04-03T00:00:00.000Z", worked: true, holiday: true },
    ])
    expect(balance.holidayEarned).toBe(1)
  })

  it("recalculates compensation when attendance is corrected instead of posting another increment", () => {
    const day = { date: "2026-01-06", worked: true, holiday: true }
    expect(vacationBalance("2020-01-01", 2026, "2026-12-31", [], [day]).earned).toBe(31)
    expect(vacationBalance("2020-01-01", 2026, "2026-12-31", [], [day]).earned).toBe(31)
    expect(vacationBalance("2020-01-01", 2026, "2026-12-31", [], [{ ...day, worked: false }]).earned).toBe(30)
  })

  it("deducts taken and reserved leave from the combined balance", () => {
    const balance = vacationBalance("2020-01-01", 2026, "2026-06-30", [
      { startsOn: "2026-03-01", endsOn: "2026-03-05" },
      { startsOn: "2026-07-01", endsOn: "2026-07-03" },
    ], [{ date: "2026-01-06", worked: true, holiday: true }])
    expect(balance).toMatchObject({ vacationEarned: 15, holidayEarned: 1, earned: 16, annual: 31, taken: 5, reserved: 3, available: 8, annualRemaining: 23 })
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
