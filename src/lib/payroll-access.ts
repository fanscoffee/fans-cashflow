import { canManageEmployees } from "@/lib/employee-profile"
import { isRole } from "@/lib/roles"
import { UserRole } from "@/lib/database-enums"

type Actor = { id: string; role: string }

// Despliegue en dos fases: preservar acceso hasta confirmar responsables.
// Cualquier modo desconocido falla cerrado, nunca amplía permisos.
export function canManagePayroll(actor: Actor) {
  if (!canManageEmployees(actor.role)) return false
  const mode = process.env.PAYROLL_ACCESS_MODE || "legacy"
  if (mode === "legacy") return true
  if (mode !== "restricted") return false
  const ids = (process.env.PAYROLL_MANAGER_USER_IDS || "").split(",").map((id) => id.trim()).filter(Boolean)
  return ids.includes(actor.id)
}

export function canReadPayroll(actor: Actor, userId: string) {
  return (isRole(actor.role, UserRole.EMPLOYEE) && actor.id === userId) || canManagePayroll(actor)
}
