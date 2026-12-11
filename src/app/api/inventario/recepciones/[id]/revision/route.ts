import { NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { canManageInventoryReceptions } from "@/lib/inventory-permissions"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"

const reviewSchema = z.object({
  reviewed: z.boolean(),
  updatedAt: z.iso.datetime(),
}).strict()

const reviewSelect = {
  id: true,
  reviewedAt: true,
  reviewedBy: { select: { name: true } },
  updatedAt: true,
} satisfies Prisma.ReceiptSelect

export const PATCH = withAuth(async (req, session, context) => {
  if (!canManageInventoryReceptions(session.user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const input = reviewSchema.safeParse(await req.json().catch(() => null))
  if (!input.success) return NextResponse.json({ error: "Datos de revisión no válidos" }, { status: 400 })
  const { id } = await context.params
  const { reviewed, updatedAt } = input.data
  const version = new Date(updatedAt)

  try {
    const receipt = await prisma.receipt.update({
      where: { id, updatedAt: version, reviewedAt: reviewed ? null : { not: null } },
      data: {
        reviewedAt: reviewed ? new Date() : null,
        reviewedById: reviewed ? session.user.id : null,
        // Keep the content version stable when only the review changes.
        updatedAt: version,
      },
      select: reviewSelect,
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return null
      throw error
    })
    if (receipt) return NextResponse.json(receipt)

    const current = await prisma.receipt.findUnique({ where: { id }, select: reviewSelect })
    if (!current) return NextResponse.json({ error: "Recepción no encontrada" }, { status: 404 })
    if (current.updatedAt.getTime() !== version.getTime() || Boolean(current.reviewedAt) !== reviewed) {
      return NextResponse.json({ error: "La recepción cambió. Vuelve a revisar sus datos." }, { status: 409 })
    }
    return NextResponse.json(current)
  } catch {
    return NextResponse.json({ error: "No se pudo guardar la revisión" }, { status: 500 })
  }
})
