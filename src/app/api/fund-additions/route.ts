import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { lockShiftFund } from "@/lib/shift-fund"
import { fundErrorResponse, fundPrivateHeaders } from "@/lib/fund-http"
import { toN } from "@/lib/money"

const fundAdditionSchema = z.object({
  amount: z.number().finite().min(0.01, "El monto debe ser mayor a 0").max(1_000_000_000),
  description: z.string().trim().max(500).optional(),
})

export const GET = withAuth(async (_req, session) => {
  if (!hasAnyRole(session.user.role, [UserRole.PARTNER, UserRole.ADMIN])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  try {
    const additions = await prisma.fundAddition.findMany({
      include: {
        createdBy: { select: { name: true, email: true } },
        corrections: { orderBy: { revision: "desc" }, include: { createdBy: { select: { name: true, email: true } } } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    })
    return NextResponse.json(additions.map((addition) => ({
      ...addition, originalAmount: toN(addition.amount), amount: toN(addition.corrections?.[0]?.amount ?? addition.amount),
      revision: addition.corrections?.[0]?.revision ?? 0,
    })), { headers: fundPrivateHeaders })
  } catch (error) { return fundErrorResponse(error) }
})

export const POST = withAuth(async (req, session) => {
  if (!hasAnyRole(session.user.role, [UserRole.PARTNER, UserRole.ADMIN])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  try {
    const body = await req.json()
    const data = fundAdditionSchema.parse(body)

    const addition = await prisma.$transaction(async (tx) => {
      await lockShiftFund(tx)
      const created = await tx.fundAddition.create({
        data: {
          amount: data.amount,
          description: data.description || null,
          createdById: session.user.id,
        },
        include: { createdBy: { select: { name: true, email: true } } },
      })

      const openShift = await tx.shift.findFirst({
        where: { status: "ABIERTO" },
      })
      if (openShift) {
        await tx.shift.update({
          where: { id: openShift.id },
          data: {
            openingFund: { increment: data.amount },
            closingFund: { increment: data.amount },
          },
        })
      }
      return created
    })

    return NextResponse.json(addition, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: "Error al registrar el depósito" },
      { status: 500 }
    )
  }
})
