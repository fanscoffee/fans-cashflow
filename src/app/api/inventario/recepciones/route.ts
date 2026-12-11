import { NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { canManageInventoryReceptions, canRegisterInventoryReception } from "@/lib/inventory-permissions"
import { getFirstSearchParam } from "@/lib/request-params"
import { receptionSchema } from "@/lib/reception-input"
import { receptionLineData, validateReceptionProducts } from "@/lib/receptions"

export const GET = withAuth(async (req, session) => {
  const canManage = canManageInventoryReceptions(session.user)
  const { searchParams } = new URL(req.url)
  const search = searchParams.get("search") || ""
  const supplierId = getFirstSearchParam(searchParams, "supplierId", "proveedorId") || ""
  const startDate = getFirstSearchParam(searchParams, "startDate", "fechaDesde") || ""
  const endDate = getFirstSearchParam(searchParams, "endDate", "fechaHasta") || ""
  const review = searchParams.get("review") || ""
  if (review && !canManage) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  if (review && review !== "pending" && review !== "reviewed") {
    return NextResponse.json({ error: "Estado de revisión no válido" }, { status: 400 })
  }

  const requestedPage = Number(searchParams.get("page") || "1")
  const requestedPageSize = Number(searchParams.get("pageSize") || "20")
  const pageSize = Number.isInteger(requestedPageSize) ? Math.min(100, Math.max(1, requestedPageSize)) : 20

  const where: Prisma.ReceiptWhereInput = {}

  if (search) {
    where.deliveryNoteCode = { contains: search, mode: "insensitive" }
  }
  if (supplierId) {
    where.supplierId = supplierId
  }
  if (startDate || endDate) {
    where.receivedAt = {
      ...(startDate && { gte: new Date(startDate) }),
      ...(endDate && { lte: new Date(`${endDate}T23:59:59.999Z`) }),
    }
  }

  const pendingWhere = { ...where, reviewedAt: null }
  const reviewedWhere = { ...where, reviewedAt: { not: null } }
  const result = await prisma.$transaction(async (tx) => {
    const matches = await tx.receipt.count({ where })
    const pending = canManage ? await tx.receipt.count({ where: pendingWhere }) : 0
    const reviewed = matches - pending
    const total = review === "pending" ? pending : review === "reviewed" ? reviewed : matches
    const lastPage = Math.max(1, Math.ceil(total / pageSize))
    const page = Number.isSafeInteger(requestedPage) ? Math.min(lastPage, Math.max(1, requestedPage)) : 1

    const receipts = await tx.receipt.findMany({
      where: review === "pending" ? pendingWhere : review === "reviewed" ? reviewedWhere : where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      omit: { reviewedById: true, reviewedAt: !canManage },
      include: {
        supplier: { select: { legalName: true } },
        receivedBy: { select: { name: true } },
        _count: { select: { lines: true } },
        ...(canManage ? {
          invoice: {
            select: {
              id: true,
              series: true,
              number: true,
              workflowStatus: true,
              accountingInvoice: { select: { id: true, reconciliationStatus: true } },
            },
          },
        } : {}),
      },
    })

    return { receipts, total, page, pageSize, ...(canManage && { reviewCounts: { pending, reviewed } }) }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })

  return NextResponse.json(result)
})

export const POST = withAuth(async (req, session) => {
  if (!canRegisterInventoryReception(session.user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  try {
    const { deliveryNoteCode, supplierId, receivedAt, notes, transportCost, lines } = receptionSchema.parse(await req.json())

    const existing = await prisma.receipt.findUnique({
      where: { deliveryNoteCode_supplierId: { deliveryNoteCode, supplierId } },
    })
    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una recepción con este código de albarán para este proveedor" },
        { status: 400 }
      )
    }

    const productError = await validateReceptionProducts(supplierId, lines)
    if (productError) return NextResponse.json({ error: productError }, { status: 400 })

    const receipt = await prisma.$transaction(async (tx) => {
      const rec = await tx.receipt.create({
        data: {
          deliveryNoteCode,
          supplierId,
          receivedAt: new Date(receivedAt),
          receivedById: session.user.id,
          notes: notes || null,
          transportCost,
          lines: {
            create: lines.map(receptionLineData),
          },
        },
        omit: { reviewedAt: true, reviewedById: true },
        include: {
          supplier: { select: { legalName: true } },
          lines: {
            include: {
              product: {
                select: { code: true, posDescription: true, purchaseUnit: true, isWeightBased: true },
              },
            },
          },
        },
      })
      return rec
    })

    return NextResponse.json(receipt, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Datos no válidos" }, { status: 400 })
    }
    const message =
      error instanceof Error ? error.message : "Error al crear recepción"
    return NextResponse.json({ error: message }, { status: 500 })
  }
})
