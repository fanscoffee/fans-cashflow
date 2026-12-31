import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { Prisma } from "@/generated/prisma/client"
import { UserRole } from "@/lib/database-enums"
import { isRole } from "@/lib/roles"
import { readCurrentFund } from "@/lib/fund-correction-service"
import { fundErrorResponse, fundPrivateHeaders } from "@/lib/fund-http"

export const GET = withAuth(async (_req, session) => {
  if (isRole(session.user.role, UserRole.BAKERY)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }
  try {
    const fund = await prisma.$transaction(async (tx) => (await readCurrentFund(tx)).fund.toNumber(), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    })
    return NextResponse.json({ fund }, { headers: fundPrivateHeaders })
  } catch (error) { return fundErrorResponse(error) }
})
