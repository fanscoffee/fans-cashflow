import { NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { FundCorrectionError } from "@/lib/fund-correction-service"

export const fundPrivateHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" }
export function fundErrorResponse(error: unknown) {
  if (error instanceof FundCorrectionError) return NextResponse.json({ error: error.message }, { status: error.status, headers: fundPrivateHeaders })
  if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Datos no válidos" }, { status: 400, headers: fundPrivateHeaders })
  if (error instanceof SyntaxError) return NextResponse.json({ error: "Datos no válidos" }, { status: 400, headers: fundPrivateHeaders })
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (["P2021", "P2022"].includes(error.code)) return NextResponse.json({ error: "Aplica la migración de rectificaciones del fondo antes de utilizar esta función" }, { status: 503, headers: fundPrivateHeaders })
    if (["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "La operación ha cambiado. Recarga y vuelve a revisarla." }, { status: 409, headers: fundPrivateHeaders })
  }
  return NextResponse.json({ error: "No se pudo completar la operación del fondo" }, { status: 500, headers: fundPrivateHeaders })
}
