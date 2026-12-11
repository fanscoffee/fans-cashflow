import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { canManageInventoryReceptions } from "@/lib/inventory-permissions"
import { receptionSchema } from "@/lib/reception-input"
import { receptionLineData, validateReceptionProducts } from "@/lib/receptions"

export const GET = withAuth(async (_req, session, context) => {
  const { id } = await context.params
  const canManage = canManageInventoryReceptions(session.user)

  const receipt = await prisma.receipt.findUnique({
    where: { id },
    omit: { reviewedById: true, reviewedAt: !canManage },
    include: {
      supplier: { select: { id: true, legalName: true, taxId: true } },
      receivedBy: { select: { name: true } },
      lines: {
        include: {
          product: {
            select: {
              id: true,
              code: true,
              posDescription: true,
              purchaseUnit: true,
              isWeightBased: true,
              itemType: true,
              purchaseVatPercentage: true,
              vatPercentage: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      ...(canManage ? {
        reviewedBy: { select: { name: true } },
        invoice: {
          select: {
            id: true,
            series: true,
            number: true,
            workflowStatus: true,
            accountingInvoice: { select: { id: true, invoiceNumber: true, reconciliationStatus: true } },
          },
        },
      } : {}),
    },
  })

  if (!receipt) {
    return NextResponse.json(
      { error: "Recepción no encontrada" },
      { status: 404 }
    )
  }

  return NextResponse.json(receipt)
})

export const PATCH = withAuth(async (req, session, context) => {
  if (!canManageInventoryReceptions(session.user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { id } = await context.params

  try {
    const input = receptionSchema.parse(await req.json())
    const existing = await prisma.receipt.findUnique({ where: { id }, select: { id: true, invoiceId: true } })
    if (!existing) return NextResponse.json({ error: "Recepción no encontrada" }, { status: 404 })
    if (existing.invoiceId) return NextResponse.json({ error: "No se puede modificar un albarán vinculado a una factura", code: "RECEIPT_ALREADY_LINKED" }, { status: 409 })

    const duplicate = await prisma.receipt.findFirst({
      where: {
        deliveryNoteCode: input.deliveryNoteCode,
        supplierId: input.supplierId,
        id: { not: id },
      },
      select: { id: true },
    })
    if (duplicate) {
      return NextResponse.json({ error: "Ya existe una recepción con este código de albarán para este proveedor" }, { status: 400 })
    }

    const productError = await validateReceptionProducts(input.supplierId, input.lines)
    if (productError) return NextResponse.json({ error: productError }, { status: 400 })

    const receipt = await prisma.$transaction((tx) => tx.receipt.update({
      where: { id },
      data: {
        deliveryNoteCode: input.deliveryNoteCode,
        supplierId: input.supplierId,
        receivedAt: new Date(input.receivedAt),
        notes: input.notes || null,
        transportCost: input.transportCost,
        reviewedAt: null,
        reviewedById: null,
        lines: {
          deleteMany: {},
          create: input.lines.map(receptionLineData),
        },
      },
      include: {
        supplier: { select: { id: true, legalName: true, taxId: true } },
        receivedBy: { select: { name: true } },
        lines: {
          include: {
            product: {
              select: {
                id: true,
                code: true,
                posDescription: true,
                purchaseUnit: true,
                isWeightBased: true,
                itemType: true,
                purchaseVatPercentage: true,
                vatPercentage: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }))

    return NextResponse.json(receipt)
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Datos no válidos" }, { status: 400 })
    const message = error instanceof Error ? error.message : "Error al modificar recepción"
    return NextResponse.json({ error: message }, { status: 500 })
  }
})

export const DELETE = withAuth(async (req, session, context) => {
  if (!canManageInventoryReceptions(session.user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { id } = await context.params

  try {
    const existing = await prisma.receipt.findUnique({ where: { id }, select: { id: true, invoiceId: true } })
    if (!existing) {
      return NextResponse.json(
        { error: "Recepción no encontrada" },
        { status: 404 }
      )
    }
    if (existing.invoiceId) return NextResponse.json({ error: "No se puede eliminar un albarán vinculado a una factura", code: "RECEIPT_ALREADY_LINKED" }, { status: 409 })

    await prisma.receipt.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al eliminar recepción"
    return NextResponse.json({ error: message }, { status: 500 })
  }
})
