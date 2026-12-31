import { z } from "zod"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole, isRole } from "@/lib/roles"

export const employeeTeamSchema = z.enum(["COFFEE_SHOP", "BAKERY"])
export const employeeTeamsSchema = z.array(employeeTeamSchema).min(1, "Selecciona al menos un equipo").max(2)
  .refine((teams) => new Set(teams).size === teams.length, "No repitas equipos")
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

// [] conserva la pertenencia anterior para perfiles aún no configurados.
// Los equipos de planificación nunca amplían permisos de acceso del rol.
export function employeeTeams(role?: string, configured?: readonly EmployeeTeam[]): EmployeeTeam[] {
  if (!hasEmployeeProfile(role)) return []
  if (configured?.length) {
    const parsed = employeeTeamsSchema.safeParse(configured)
    return parsed.success ? parsed.data : []
  }
  const team = employeeTeamForRole(role)
  return team ? [team] : []
}
