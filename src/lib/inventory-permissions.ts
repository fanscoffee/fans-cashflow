import { UserRole } from "@/lib/database-enums"
import { hasAnyRole, isRole } from "@/lib/roles"

type InventoryUser = {
  role?: string | null
  name?: string | null
}

export function canDeleteInventoryItems(user: InventoryUser | null | undefined) {
  if (isRole(user?.role, UserRole.ADMIN)) return true
  return isRole(user?.role, UserRole.PARTNER) && user?.name?.trim().toLocaleUpperCase("es-ES") === "YOMI"
}

export function canRegisterInventoryReception(user: InventoryUser | null | undefined) {
  return canManageInventoryReceptions(user) || isRole(user?.role, UserRole.EMPLOYEE)
}

export function canManageInventoryReceptions(user: InventoryUser | null | undefined) {
  return hasAnyRole(user?.role, [UserRole.ADMIN, UserRole.PARTNER])
}
