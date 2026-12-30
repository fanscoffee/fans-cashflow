import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { canManageEmployees, canReadEmployee, employeeYearSchema, employeeToday } from "@/lib/employee-profile"
import { changeEmployeeProfile, readEmployeeProfile } from "@/lib/employee-profile-service"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"
import { canManagePayroll, canReadPayroll } from "@/lib/payroll-access"

export const GET = withAuth(async (request, session, context) => {
  const { userId } = await context.params
  if (!canReadEmployee(session.user, userId)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const year = employeeYearSchema.parse(new URL(request.url).searchParams.get("year") || employeeToday().slice(0, 4))
    const payrollAccess = { read: canReadPayroll(session.user, userId), manage: canManagePayroll(session.user) }
    return NextResponse.json({
      ...await readEmployeeProfile(userId, year, payrollAccess.read), payrollAccess,
    }, { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})

export const PATCH = withAuth(async (request, session, context) => {
  if (!canManageEmployees(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const { userId } = await context.params
    await changeEmployeeProfile(userId, session.user.id, await request.json())
    return NextResponse.json({ ok: true }, { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})
