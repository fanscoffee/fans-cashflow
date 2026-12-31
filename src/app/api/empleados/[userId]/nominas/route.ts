import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { prisma } from "@/lib/prisma"
import { payslipPeriodSchema } from "@/lib/employee-profile"
import { hasEmployeeProfile } from "@/lib/employee-team"
import { canManagePayroll } from "@/lib/payroll-access"
import { auditEmployee, EmployeeProfileError, lockEmployee } from "@/lib/employee-profile-service"
import { employeeErrorResponse, employeePrivateHeaders } from "@/lib/employee-profile-http"
import { getEmployeeStorage, maxPayslipBytes } from "@/lib/employee-storage"

export const POST = withAuth(async (request, session, context) => {
  if (!canManagePayroll(session.user)) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  try {
    const { userId } = await context.params
    const form = await request.formData()
    const period = payslipPeriodSchema.parse({ year: form.get("year"), month: form.get("month") })
    const file = form.get("file")
    if (!(file instanceof File) || file.type !== "application/pdf" || file.size <= 0 || file.size > maxPayslipBytes) {
      throw new EmployeeProfileError("Sube una nómina PDF de hasta 6 MiB")
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") throw new EmployeeProfileError("El archivo no contiene un PDF válido")
    const target = await prisma.employeeProfile.findUnique({ where: { userId }, select: { id: true, user: { select: { role: true } } } })
    if (!target || !hasEmployeeProfile(target.user.role)) throw new EmployeeProfileError("Configura primero el perfil de un empleado", 409)
    const storage = await getEmployeeStorage()
    const storageKey = `${userId}/${period.year}/${randomUUID()}.pdf`
    const upload = await storage.upload(storageKey, bytes, { contentType: "application/pdf", upsert: false })
    if (upload.error) throw new EmployeeProfileError("No se pudo guardar la nómina", 502)
    try {
      const saved = await prisma.$transaction(async (tx) => {
        await lockEmployee(tx, userId)
        const record = await tx.employeePayslip.create({ data: {
          profileId: target.id, ...period, storageKey, sizeBytes: bytes.length,
          fileName: file.name.replace(/[\r\n]/g, "").slice(0, 255) || "nomina.pdf", uploadedById: session.user.id,
        } })
        await auditEmployee(tx, session.user.id, userId, "EMPLOYEE_PAYSLIP_UPLOADED", { id: record.id, ...period })
        return { id: record.id }
      })
      return NextResponse.json(saved, { status: 201, headers: employeePrivateHeaders })
    } catch (error) {
      await storage.remove([storageKey])
      throw error
    }
  } catch (error) { return employeeErrorResponse(error) }
})
