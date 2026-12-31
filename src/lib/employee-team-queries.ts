import type { Prisma } from "@/generated/prisma/client"
import { UserRole } from "@/lib/database-enums"
import { employeeTeamRole, type EmployeeTeam } from "@/lib/employee-team"
import { FIRST_ACTIVE_AUTH_VERSION } from "@/lib/user-access"

export function employeeUserWhere(active = true): Prisma.UserWhereInput {
  return { role: { in: [UserRole.EMPLOYEE, UserRole.BAKERY] }, ...(active ? { authVersion: { gte: FIRST_ACTIVE_AUTH_VERSION } } : {}) }
}

export function employeeTeamUserWhere(team: EmployeeTeam, active = true): Prisma.UserWhereInput {
  return {
    ...employeeUserWhere(active),
    OR: [
      { employeeProfile: { is: { teams: { has: team } } } },
      {
        role: employeeTeamRole(team),
        OR: [{ employeeProfile: { is: null } }, { employeeProfile: { is: { teams: { isEmpty: true } } } }],
      },
    ],
  }
}
