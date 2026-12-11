import { NextResponse } from "next/server"
import { z } from "zod"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { lockShiftFund, recalculateShiftFundFinal } from "@/lib/shift-fund"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole, isRole } from "@/lib/roles"

async function checkAccess(tx: Prisma.TransactionClient, shiftId: string, userId: string, userRole: string) {
  const shift = await tx.shift.findUnique({ where: { id: shiftId } })
  const isAdminOrPartner = hasAnyRole(userRole, [UserRole.ADMIN, UserRole.PARTNER])
  if (!shift || (!isAdminOrPartner && shift.createdById !== userId)) {
    return NextResponse.json({ error: "Turno no encontrado" }, { status: 404 })
  }
  if (shift.status !== "ABIERTO") {
    return NextResponse.json({ error: "El turno ya está cerrado" }, { status: 409 })
  }
  return null
}

export const POST = withAuth(async () => {
  return NextResponse.json({ error: "Los gastos nuevos deben registrarse desde el módulo de pagos" }, { status: 410 })
})

export const PATCH = withAuth(async (req, session, context) => {
  if (isRole(session.user.role, UserRole.BAKERY)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }
  const { shiftId } = await context.params

  try {
    const body = await req.json()
    const data = z.object({
      expenseId: z.string(),
      supplier: z.string().min(1).optional(),
      amount: z.number().min(0.01).optional(),
    }).parse(body)

    return await prisma.$transaction(async (tx) => {
      await lockShiftFund(tx)
      const accessError = await checkAccess(tx, shiftId, session.user.id, session.user.role)
      if (accessError) return accessError

      const existingExpense = await tx.expense.findFirst({
        where: { id: data.expenseId, shiftId },
        select: { id: true },
      })
      if (!existingExpense) {
        return NextResponse.json({ error: "Gasto no encontrado" }, { status: 404 })
      }

      const expense = await tx.expense.update({
        where: { id: existingExpense.id },
        data: { supplier: data.supplier, amount: data.amount },
      })
      await recalculateShiftFundFinal(shiftId, tx)
      return NextResponse.json(expense)
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: "Error al actualizar el gasto" },
      { status: 500 }
    )
  }
})

export const DELETE = withAuth(async (req, session, context) => {
  if (isRole(session.user.role, UserRole.BAKERY)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }
  const { shiftId } = await context.params

  try {
    const { expenseId } = z.object({ expenseId: z.string().min(1) }).parse(await req.json())
    return await prisma.$transaction(async (tx) => {
      await lockShiftFund(tx)
      const accessError = await checkAccess(tx, shiftId, session.user.id, session.user.role)
      if (accessError) return accessError

      const existingExpense = await tx.expense.findFirst({
        where: { id: expenseId, shiftId },
        select: { id: true },
      })
      if (!existingExpense) return NextResponse.json({ error: "Gasto no encontrado" }, { status: 404 })
      await tx.expense.delete({ where: { id: existingExpense.id } })
      await recalculateShiftFundFinal(shiftId, tx)
      return NextResponse.json({ ok: true })
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Datos no válidos" }, { status: 400 })
    }
    return NextResponse.json(
      { error: "Error al eliminar el gasto" },
      { status: 500 }
    )
  }
})
