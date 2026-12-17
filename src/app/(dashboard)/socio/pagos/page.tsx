"use client"

import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import PaymentsPanel from "@/components/payments/payments-panel"

export default function PartnerPaymentsPage() {
  const { data: session, status } = useSession()
  if (status === "loading") return <div className="flex min-h-screen items-center justify-center bg-gray-50"><p className="text-gray-500">Cargando...</p></div>
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle={`Pagos — ${session?.user?.name || session?.user?.email || ""}`} />
      <main className="app-container app-content"><PaymentsPanel /></main>
    </div>
  )
}
