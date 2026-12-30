import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { prisma } from "@/lib/prisma"
import { canManagePayroll, canReadPayroll } from "@/lib/payroll-access"
import { auditEmployee, EmployeeProfileError, lockEmployee } from "@/lib/employee-profile-service"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"
import { getEmployeeStorage } from "@/lib/employee-storage"

export const GET = withAuth(async (_request, session, context) => {
  try {
    const { id } = await context.params
    const payslip = await prisma.employeePayslip.findUnique({
      where: { id }, include: { profile: { select: { userId: true } } },
    })
    if (!payslip || payslip.withdrawnAt || !canReadPayroll(session.user, payslip.profile.userId)) {
      throw new EmployeeProfileError("Nómina no encontrada", 404)
    }
    const storage = await getEmployeeStorage()
    const download = await storage.download(payslip.storageKey)
    if (download.error || !download.data) throw new EmployeeProfileError("No se pudo descargar la nómina", 502)
    const content = new Uint8Array(await download.data.arrayBuffer())
    await auditEmployee(prisma, session.user.id, payslip.profile.userId, "EMPLOYEE_PAYSLIP_SERVED", { id: payslip.id })
    const safeName = payslip.fileName.replace(/[^a-zA-Z0-9._-]/g, "_") || "nomina.pdf"
    return new NextResponse(content, {
      headers: {
        ...employeePrivateHeaders, "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `attachment; filename="${safeName}"`,
      },
    })
  } catch (error) { return employeeErrorResponse(error) }
})

export const DELETE = withAuth(async (_request, session, context) => {
  if (!canManagePayroll(session.user)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const { id } = await context.params
    await prisma.$transaction(async (tx) => {
      const payslip = await tx.employeePayslip.findUnique({ where: { id }, include: { profile: { select: { userId: true } } } })
      if (!payslip || payslip.withdrawnAt) throw new EmployeeProfileError("Nómina no encontrada", 404)
      await lockEmployee(tx, payslip.profile.userId)
      await tx.employeePayslip.update({ where: { id }, data: { withdrawnAt: new Date() } })
      await auditEmployee(tx, session.user.id, payslip.profile.userId, "EMPLOYEE_PAYSLIP_WITHDRAWN", { id })
    })
    // Retain the private object for audit; a withdrawn record is no longer downloadable.
    return NextResponse.json({ ok: true }, { headers: employeePrivateHeaders })
  } catch (error) { return employeeErrorResponse(error) }
})
