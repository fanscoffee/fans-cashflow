import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { canManageEmployees, employeeToday } from "@/lib/employee-profile"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"
import { scheduleMonday, scheduleWeekSchema } from "@/lib/employee-schedule"
import { confirmScheduleHoliday, publishEmployeeSchedule, readEmployeeSchedule } from "@/lib/employee-schedule-service"

export const GET = withAuth(async (request, session) => {
  try {
    const startsOn = scheduleWeekSchema.parse(new URL(request.url).searchParams.get("week") || scheduleMonday(employeeToday()))
    return NextResponse.json(await readEmployeeSchedule(session.user, startsOn), { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})

export const PUT = withAuth(async (request, session) => {
  if (!canManageEmployees(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: employeePrivateHeaders })
  try {
    const body = await request.text()
    if (body.length > 200000) return NextResponse.json({ error: "El cuadrante es demasiado grande" }, { status: 413, headers: employeePrivateHeaders })
    return NextResponse.json(await publishEmployeeSchedule(session.user, JSON.parse(body)), { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})

export const POST = withAuth(async (request, session) => {
  if (!canManageEmployees(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: employeePrivateHeaders })
  try {
    const body = await request.text()
    if (body.length > 2000) return NextResponse.json({ error: "Petición demasiado grande" }, { status: 413, headers: employeePrivateHeaders })
    return NextResponse.json(await confirmScheduleHoliday(session.user, JSON.parse(body)), { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})
