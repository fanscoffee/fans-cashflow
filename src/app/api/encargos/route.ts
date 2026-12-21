import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { isOrderDeliveryLocation } from "@/types/order"
import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"

const orderSchema = z.object({
  clientName: z.string().trim().min(1, "El nombre del cliente es obligatorio").max(160),
  clientPhone: z.string().trim().min(1, "El teléfono del cliente es obligatorio").max(40),
  deliveryDate: z.string().refine((value) => Number.isFinite(new Date(value).getTime()), "Fecha no válida"),
  deliveryLocation: z.string().trim().min(1, "El local de entrega es obligatorio").refine(isOrderDeliveryLocation, "Local de entrega no válido"),
  comment: z.string().trim().max(1000).optional(),
})

export const GET = withAuth(async (req, session) => {
  const { searchParams } = new URL(req.url)
  const month = searchParams.get("month")
  const year = searchParams.get("year")

  const role = session.user.role
  const isAdminOrPartner = hasAnyRole(role, [UserRole.ADMIN, UserRole.PARTNER])

  const where: Record<string, unknown> = {}

  if (isAdminOrPartner && month && year) {
    const monthNumber = Number(month)
    const yearNumber = Number(year)
    if (!Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12 || !Number.isInteger(yearNumber) || yearNumber < 2000 || yearNumber > 2100) {
      return NextResponse.json({ error: "Periodo no válido" }, { status: 400 })
    }
    const startDate = new Date(yearNumber, monthNumber - 1, 1)
    const endDate = new Date(yearNumber, monthNumber, 1)
    where.deliveryDate = { gte: startDate, lt: endDate }
  } else if (!isAdminOrPartner) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    where.deliveryDate = { gte: today }
  }

  const include = {
    createdBy: { select: { name: true, email: true } },
    ...(isAdminOrPartner && isCouponCapabilityEnabled() && {
      coupon: {
        select: {
          code: true,
          discountPercentage: true,
          scheduledFor: true,
          sendStatus: true,
          sentAt: true,
          expiresAt: true,
          usedAt: true,
        },
      },
    }),
  }

  const orders = await prisma.order.findMany({
    where,
    include,
    orderBy: { deliveryDate: "asc" },
  })

  return NextResponse.json(orders)
})

export const POST = withAuth(async (req, session) => {
  try {
    const body = await req.json()
    const data = orderSchema.parse(body)

    const order = await prisma.order.create({
      data: {
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        deliveryDate: new Date(data.deliveryDate),
        deliveryLocation: data.deliveryLocation,
        comment: data.comment || null,
        createdById: session.user.id,
      },
      include: { createdBy: { select: { name: true, email: true } } },
    })

    return NextResponse.json(order, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: "Error al crear el encargo" },
      { status: 500 }
    )
  }
})
