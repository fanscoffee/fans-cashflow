"use client"

import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import AccountingPanel from "@/components/accounting/accounting-panel"

export default function AccountingPage() {
  const { data: session, status } = useSession()
  if (status === "loading") return <div className="flex min-h-screen items-center justify-center bg-gray-50"><p className="text-gray-500">Cargando...</p></div>
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle={`Gestoría — ${session?.user?.name || session?.user?.email || ""}`} />
      <main className="app-container app-content"><AccountingPanel /></main>
    </div>
  )
}
