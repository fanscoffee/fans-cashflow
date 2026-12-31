import { z } from "zod"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole, isRole } from "@/lib/roles"

export const employeeTeamSchema = z.enum(["COFFEE_SHOP", "BAKERY"])
export type EmployeeTeam = z.infer<typeof employeeTeamSchema>
export const employeeTeamLabels: Record<EmployeeTeam, string> = { COFFEE_SHOP: "Cafetería", BAKERY: "Obrador" }

export function hasEmployeeProfile(role?: string) {
  return hasAnyRole(role, [UserRole.EMPLOYEE, UserRole.BAKERY])
}

export function employeeTeamForRole(role?: string): EmployeeTeam | undefined {
  if (isRole(role, UserRole.EMPLOYEE)) return "COFFEE_SHOP"
  if (isRole(role, UserRole.BAKERY)) return "BAKERY"
}

export function employeeTeamRole(team: EmployeeTeam) {
  return team === "BAKERY" ? UserRole.BAKERY : UserRole.EMPLOYEE
}
