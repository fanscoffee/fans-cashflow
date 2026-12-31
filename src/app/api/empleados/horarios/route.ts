import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { canManageEmployees, canReadEmployee, employeeToday } from "@/lib/employee-profile"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"
import { scheduleMonday, scheduleUserIdSchema, scheduleWeekSchema } from "@/lib/employee-schedule"
import { employeeTeamSchema } from "@/lib/employee-team"
import { confirmScheduleHoliday, publishEmployeeSchedule, readEmployeeSchedule } from "@/lib/employee-schedule-service"

export const GET = withAuth(async (request, session) => {
  try {
    const query = new URL(request.url).searchParams
    const startsOn = scheduleWeekSchema.parse(query.get("week") || scheduleMonday(employeeToday()))
    const userId = scheduleUserIdSchema.optional().parse(query.get("userId") ?? undefined)
    const team = employeeTeamSchema.optional().parse(query.get("team") ?? undefined)
    if (userId && !canReadEmployee(session.user, userId)) return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: employeePrivateHeaders })
    const schedule = team
      ? await readEmployeeSchedule(session.user, startsOn, userId, team)
      : await readEmployeeSchedule(session.user, startsOn, userId)
    return NextResponse.json(schedule, { headers: employeePrivateHeaders })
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
