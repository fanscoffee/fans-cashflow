"use client"

import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import InventoryPage from "@/components/inventory/inventory-page"
import { canDeleteInventoryItems } from "@/lib/inventory-permissions"

export default function PartnerInventoryPage() {
  const { data: session, status } = useSession()

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-gray-500">Cargando...</p>
      </div>
    )
  }

  return (
    <div className="min-h-dvh">
      <AppHeader
        title="Fans Cashflow"
        subtitle={`Inventario — ${session?.user?.name || session?.user?.email}`}
      />
      <main className="app-container app-content">
         <InventoryPage canDeleteProductsAndSuppliers={canDeleteInventoryItems(session?.user)} />
      </main>
    </div>
  )
}
