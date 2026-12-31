// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const storage = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  from: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: { findUnique: vi.fn() },
    userPaymentAssignment: { findFirst: vi.fn() },
    paymentAttachment: { create: vi.fn() },
    auditEvent: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}))
vi.mock("@/lib/payments-storage", () => ({
  paymentStorageBucket: "payment-documents",
  getPaymentStorage: vi.fn(),
}))

import { POST } from "../route"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getPaymentStorage } from "@/lib/payments-storage"

function uploadRequest(file: File) {
  const form = new FormData()
  form.set("invoiceId", "invoice-1")
  form.set("file", file)
  return new NextRequest("http://localhost/api/pagos/adjuntos", { method: "POST", body: form })
}

describe("POST /api/pagos/adjuntos", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "user-1", role: "ADMIN" } } as any)
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({ id: "invoice-1", entity: "BAKERY", accountingInvoice: { id: "capture-1" } } as any)
    vi.mocked(prisma.$transaction).mockImplementation(async (run: any) => run(prisma))
    vi.mocked(prisma.paymentAttachment.create).mockImplementation(((args: any) => Promise.resolve({ id: "attachment-1", ...args.data })) as any)
    storage.from.mockReturnValue(storage)
    storage.upload.mockResolvedValue({ error: null })
    storage.remove.mockResolvedValue({ error: null })
    vi.mocked(getPaymentStorage).mockReturnValue({ storage } as any)
  })

  it("rejects expense attachments before touching storage", async () => {
    const form = new FormData()
    form.set("file", new File(["test"], "justificante.pdf", { type: "application/pdf" }))
    form.set("gastoId", "gasto-1")

    const request = { formData: async () => form } as unknown as NextRequest
    const response = await POST(request)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toMatchObject({ code: "EXPENSE_ATTACHMENTS_DISABLED" })
  })

  it("adds the original to a linked invoice without editing or unlinking it, using server storage and auditing the metadata", async () => {
    const response = await POST(uploadRequest(new File(["%PDF-1.7\nsynthetic"], "original.pdf", { type: "application/pdf" })))
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ id: "attachment-1", invoiceId: "invoice-1", fileName: "original.pdf" })
    expect(storage.from).toHaveBeenCalledWith("payment-documents")
    expect(storage.upload).toHaveBeenCalledWith(expect.stringMatching(/^bakery\/facturas\/invoice-1\//), expect.any(Buffer), { contentType: "application/pdf", upsert: false })
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "ADJUNTO_SUBIDO", recordId: "invoice-1", actorId: "user-1" }),
    }))
    expect(storage.remove).not.toHaveBeenCalled()
  })

  it("keeps the REGISTER permission check before accessing storage", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } } as any)
    const response = await POST(uploadRequest(new File(["%PDF-1.7"], "original.pdf", { type: "application/pdf" })))
    expect(response.status).toBe(403)
    expect(getPaymentStorage).not.toHaveBeenCalled()
    expect(prisma.paymentAttachment.create).not.toHaveBeenCalled()
  })

  it.each([
    new File([""], "empty.pdf", { type: "application/pdf" }),
    new File(["not an allowed type"], "original.txt", { type: "text/plain" }),
    new File([new Uint8Array(6 * 1024 * 1024 + 1)], "large.pdf", { type: "application/pdf" }),
  ])("rejects empty, disallowed or oversized files before consulting the invoice", async (file) => {
    expect((await POST(uploadRequest(file))).status).toBe(400)
    expect(prisma.invoice.findUnique).not.toHaveBeenCalled()
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it("checks the real MIME signature instead of trusting the browser", async () => {
    const response = await POST(uploadRequest(new File(["not really a PDF"], "original.pdf", { type: "application/pdf" })))
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: "ATTACHMENT_CONTENT_INVALID" })
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it("leaves the invoice unvalidated if storage is not configured", async () => {
    vi.mocked(getPaymentStorage).mockReturnValue(null)
    expect((await POST(uploadRequest(new File(["%PDF-1.7"], "original.pdf", { type: "application/pdf" })))).status).toBe(503)
    expect(prisma.paymentAttachment.create).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })

  it("removes the uploaded object if its metadata cannot be saved", async () => {
    vi.mocked(prisma.paymentAttachment.create).mockRejectedValue(new Error("metadata failed"))
    const response = await POST(uploadRequest(new File(["%PDF-1.7"], "original.pdf", { type: "application/pdf" })))
    expect(response.status).toBe(500)
    expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0][0]])
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })
})
