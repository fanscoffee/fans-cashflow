import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { prisma } from "@/lib/prisma"
import { employeeTeamSchema } from "@/lib/employee-team"
import { employeeTeamUserWhere } from "@/lib/employee-team-queries"
import { canManageEmployees } from "@/lib/employee-profile"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"

export const GET = withAuth(async (request, session) => {
  if (!canManageEmployees(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const team = employeeTeamSchema.parse(new URL(request.url).searchParams.get("team") ?? "COFFEE_SHOP")
    const employees = await prisma.user.findMany({
      where: employeeTeamUserWhere(team),
      select: { id: true, name: true, email: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    })
    return NextResponse.json({ employees }, { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})
