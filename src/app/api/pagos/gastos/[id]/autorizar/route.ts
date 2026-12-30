import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"

export const PATCH = withAuth(async () => {
  return NextResponse.json({
    error: "Los gastos corrientes se registran sin autorización. Recarga la pantalla.",
    code: "EXPENSE_AUTHORIZATION_REMOVED",
  }, { status: 410 })
})
