import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { prisma } from "@/lib/prisma"
import { UserRole } from "@/lib/database-enums"
import { canManageEmployees } from "@/lib/employee-profile"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"

export const GET = withAuth(async (_request, session) => {
  if (!canManageEmployees(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const employees = await prisma.user.findMany({
      where: { role: UserRole.EMPLOYEE },
      select: { id: true, name: true, email: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    })
    return NextResponse.json({ employees }, { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})
