import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

vi.mock("@/lib/payments", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/payments")>(),
  deleteCurrentExpense: vi.fn(),
  updateCurrentExpense: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({ prisma: {} }))

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}))

import { DELETE, PATCH } from "../route"
import { deleteCurrentExpense, updateCurrentExpense } from "@/lib/payments"
import { auth } from "@/lib/auth"

const context = { params: Promise.resolve({ id: "expense-1" }) }
const url = "http://localhost/api/pagos/gastos/expense-1"
const request = new Request(url, { method: "DELETE" }) as unknown as NextRequest

describe("/api/pagos/gastos/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ user: { id: "partner-1", role: "SOCIO" } } as any)
  })

  it("deletes the requested current expense", async () => {
    vi.mocked(deleteCurrentExpense).mockResolvedValue({ id: "expense-1", status: "ANULADO" } as any)

    const response = await DELETE(request, context)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({ ok: true, expense: { id: "expense-1", status: "ANULADO" } })
    expect(deleteCurrentExpense).toHaveBeenCalledWith({ id: "partner-1", role: "SOCIO" }, "expense-1")
  })

  it("uses the authenticated user and only the submitted fields to update an expense", async () => {
    vi.mocked(updateCurrentExpense).mockResolvedValue({ id: "expense-1", amount: "36" } as never)
    const response = await PATCH(new Request(url, {
      method: "PATCH",
      body: JSON.stringify({ amount: 36 }),
    }) as NextRequest, context)

    expect(response.status).toBe(200)
    expect(updateCurrentExpense).toHaveBeenCalledWith({ id: "partner-1", role: "SOCIO" }, "expense-1", { amount: 36 })
    await expect(response.json()).resolves.toMatchObject({ id: "expense-1", amount: "36" })
  })
})
