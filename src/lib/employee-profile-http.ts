import { NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { EmployeeProfileError } from "@/lib/employee-profile-service"

export const employeePrivateHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" }
export function employeeErrorResponse(error: unknown) {
  if (error instanceof EmployeeProfileError) return NextResponse.json({ error: error.message }, { status: error.status, headers: employeePrivateHeaders })
  if (error instanceof z.ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "Datos del perfil no válidos" }, { status: 400, headers: employeePrivateHeaders })
  if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2021", "P2022"].includes(error.code)) {
    return NextResponse.json({ error: "El apartado de empleados requiere aplicar su migración de base de datos" }, { status: 503, headers: employeePrivateHeaders })
  }
  return NextResponse.json({ error: "No se pudo completar la operación del empleado" }, { status: 500, headers: employeePrivateHeaders })
}
