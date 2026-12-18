"use client"

import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import InvoicesPanel from "@/components/inventory/invoices-panel"
import CurrentExpensesTracking from "@/components/inventory/current-expenses-tracking"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"

export default function PartnerInvoicesPage() {
  const { data: session, status } = useSession()
  if (status === "loading") return <div className="flex min-h-screen items-center justify-center bg-gray-50"><p className="text-gray-500">Cargando...</p></div>
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle={`Facturas — ${session?.user?.name || session?.user?.email || ""}`} />
      <main className="app-container app-content">
        <InvoicesPanel />
        <CurrentExpensesTracking canAccess={hasAnyRole(session?.user?.role, [UserRole.ADMIN, UserRole.PARTNER])} />
      </main>
    </div>
  )
}
