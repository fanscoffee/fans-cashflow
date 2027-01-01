"use client"

import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import CurrentExpensesTracking from "@/components/inventory/current-expenses-tracking"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"

export default function PartnerExpensesPage() {
  const { data: session, status } = useSession()
  if (status === "loading") return <div className="flex min-h-screen items-center justify-center bg-gray-50"><p className="text-gray-500">Cargando...</p></div>
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle={`Gastos corrientes — ${session?.user?.name || session?.user?.email || ""}`} />
      <main className="app-container app-content">
        <p className="text-sm text-gray-600">Registra aquí los gastos ya pagados, sin autorización previa ni un segundo registro de pago.</p>
        <CurrentExpensesTracking canAccess={hasAnyRole(session?.user?.role, [UserRole.ADMIN, UserRole.PARTNER])} />
      </main>
    </div>
  )
}
