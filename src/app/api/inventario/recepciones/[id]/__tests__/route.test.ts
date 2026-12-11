import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"
import { Prisma } from "@/generated/prisma/client"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    receipt: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    product: {
      findMany: vi.fn(),
    },
    supplier: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}))

import { DELETE, PATCH } from "../route"
import { PATCH as patchReview } from "../revision/route"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

const context = { params: Promise.resolve({ id: "receipt-1" }) }

function patchRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/inventario/recepciones/receipt-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest
}

const body = {
  supplierId: "provider-1",
  deliveryNoteCode: "ALB-002",
  receivedAt: "2026-10-02",
  notes: "Corregida",
  transportCost: 2.75,
  lines: [{ productId: "product-1", receivedQuantity: 3, packageCount: 3, unitPrice: 4.5, batch: "LOT-2", dueDate: "2027-01-01" }],
}

describe("PATCH /api/inventario/recepciones/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
    vi.mocked(prisma.receipt.findUnique).mockResolvedValue({ id: "receipt-1" } as any)
    vi.mocked(prisma.receipt.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.product.findMany).mockResolvedValue([{ id: "product-1" }] as any)
  })

  it("allows SOCIO to update reception header and lines transactionally", async () => {
    const update = vi.fn().mockResolvedValue({ id: "receipt-1" })
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback({ receipt: { update } }))

    const response = await PATCH(patchRequest(body), context)

    expect(response.status).toBe(200)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "receipt-1" },
      data: expect.objectContaining({
        supplierId: "provider-1",
        deliveryNoteCode: "ALB-002",
        transportCost: 2.75,
        reviewedAt: null,
        reviewedById: null,
        lines: {
          deleteMany: {},
            create: [{
              productId: "product-1",
              receivedQuantity: 3,
              packageCount: 3,
              unitPrice: 4.5,
            batch: "LOT-2",
            dueDate: new Date("2027-01-01"),
          }],
        },
      }),
    }))
  })

  it("does not allow EMPLEADO to modify a reception", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee-1", role: "EMPLEADO" } } as any)

    const response = await PATCH(patchRequest(body), context)

    expect(response.status).toBe(403)
    expect(prisma.receipt.findUnique).not.toHaveBeenCalled()
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("allows a partner to save changes to a generic line without a catalog product", async () => {
    vi.mocked(prisma.supplier.findUnique).mockResolvedValue({ id: "provider-1" } as any)
    const update = vi.fn().mockResolvedValue({ id: "receipt-1" })
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback({ receipt: { update } }))

    const line = { productId: null, genericDescription: "Telarañas decorativas", genericVatPercentage: 21, receivedQuantity: 3, unitPrice: 2 }
    const response = await PATCH(patchRequest({ ...body, lines: [line] }), context)

    expect(response.status).toBe(200)
    expect(prisma.product.findMany).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        lines: { deleteMany: {}, create: [{ ...line, packageCount: 1, batch: null, dueDate: null }] },
      }),
    }))
  })

  it("blocks modifications when the reception is linked to an invoice", async () => {
    vi.mocked(prisma.receipt.findUnique).mockResolvedValue({ id: "receipt-1", invoiceId: "invoice-1" } as any)

    const response = await PATCH(patchRequest(body), context)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toMatchObject({ code: "RECEIPT_ALREADY_LINKED" })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})

describe("PATCH /api/inventario/recepciones/[id]/revision", () => {
  const updatedAt = new Date("2026-11-30T12:00:00Z")

  function reviewRequest(reviewed: boolean) {
    return new Request("http://localhost/api/inventario/recepciones/receipt-1/revision", {
      method: "PATCH",
      body: JSON.stringify({ reviewed, updatedAt }),
    }) as NextRequest
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "reviewer-1", role: "SOCIO" } } as any)
  })

  it.each(["ADMIN", "SOCIO"])("records the authenticated %s and leaves the content version unchanged", async (role) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "reviewer-1", role } } as any)
    const reviewedAt = new Date("2026-12-01T10:00:00Z")
    vi.mocked(prisma.receipt.update).mockResolvedValue({ id: "receipt-1", reviewedAt, updatedAt } as never)

    const response = await patchReview(reviewRequest(true), context)

    expect(response.status).toBe(200)
    expect(prisma.receipt.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "receipt-1", updatedAt, reviewedAt: null },
      data: { updatedAt, reviewedById: "reviewer-1", reviewedAt: expect.any(Date) },
    }))
  })

  it("clears the reviewer and date when undoing the check", async () => {
    vi.mocked(prisma.receipt.update).mockResolvedValue({ id: "receipt-1", reviewedAt: null, updatedAt } as never)

    expect((await patchReview(reviewRequest(false), context)).status).toBe(200)
    expect(prisma.receipt.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "receipt-1", updatedAt, reviewedAt: { not: null } },
      data: { updatedAt, reviewedAt: null, reviewedById: null },
    }))
  })

  it("does not allow EMPLEADO to review a reception", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee-1", role: "EMPLEADO" } } as any)

    expect((await patchReview(reviewRequest(true), context)).status).toBe(403)
    expect(prisma.receipt.update).not.toHaveBeenCalled()
  })

  it("refuses a stale review after the reception has been edited", async () => {
    vi.mocked(prisma.receipt.update).mockRejectedValue(new Prisma.PrismaClientKnownRequestError("No matching receipt", {
      code: "P2025", clientVersion: "7.10.0",
    }))
    vi.mocked(prisma.receipt.findUnique).mockResolvedValue({
      id: "receipt-1", reviewedAt: null, updatedAt: new Date("2026-11-30T14:00:00Z"),
    } as never)

    expect((await patchReview(reviewRequest(true), context)).status).toBe(409)
  })
})

describe("DELETE /api/inventario/recepciones/[id]", () => {
  const deleteRequest = new Request("http://localhost/api/inventario/recepciones/receipt-1", { method: "DELETE" }) as unknown as NextRequest

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } } as any)
    vi.mocked(prisma.receipt.findUnique).mockResolvedValue({ id: "receipt-1", invoiceId: null } as any)
  })

  it("blocks deletion when the reception is linked to an invoice", async () => {
    vi.mocked(prisma.receipt.findUnique).mockResolvedValue({ id: "receipt-1", invoiceId: "invoice-1" } as any)

    const response = await DELETE(deleteRequest, context)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toMatchObject({ code: "RECEIPT_ALREADY_LINKED" })
    expect(prisma.receipt.delete).not.toHaveBeenCalled()
  })
})
