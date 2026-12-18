import { fireEvent, render, screen } from "@testing-library/react"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import CouponVerifier from "@/components/coupons/coupon-verifier"
import { POST as redeem } from "../canjear/route"
import { POST as validate } from "../validar/route"

const { auth, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  db: { coupon: { findUnique: vi.fn(), updateMany: vi.fn() } },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))

const date = new Date()
const coupon = {
  id: "coupon-1", code: "FANS-123", sendStatus: "SENT", discountPercentage: 15,
  sentAt: new Date(date.getTime() - 3_600_000), expiresAt: new Date(date.getTime() + 86_400_000), usedAt: null, usedBy: null,
  order: { id: "order-1", clientName: "Ana López", clientPhone: "600 000 001", deliveryDate: date, isPaid: true, isDelivered: true },
}

function request(path: string, body: object) {
  return new NextRequest(`http://localhost/api/cupones/${path}`, { method: "POST", body: JSON.stringify(body) })
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "employee-1", role: "EMPLOYEE" } })
})
afterEach(() => vi.unstubAllGlobals())

it("checks then redeems a valid code, and records the user who redeemed it", async () => {
  db.coupon.findUnique.mockResolvedValue(coupon)
  db.coupon.updateMany.mockResolvedValue({ count: 1 })
  vi.stubGlobal("fetch", vi.fn(async (path: string, init: RequestInit) => {
    const req = new NextRequest(new URL(path, "http://localhost"), { ...init, signal: init.signal ?? undefined })
    if (path === "/api/cupones/validar") return validate(req)
    if (path === "/api/cupones/canjear") return redeem(req)
    throw new Error(`Llamada inesperada: ${path}`)
  }))
  render(<CouponVerifier />)

  const check = screen.getByRole("button", { name: "Comprobar" })
  expect(check).toBeDisabled()
  fireEvent.change(screen.getByLabelText("Código de cupón"), { target: { value: " fans-123 " } })
  fireEvent.click(check)
  expect(await screen.findByText("15%")).toBeInTheDocument()
  expect(db.coupon.updateMany).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: /canjear|marcar como usado/i }))
  expect(await screen.findByText("Código canjeado correctamente.")).toBeInTheDocument()
  expect(db.coupon.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ code: coupon.code, usedAt: null }),
    data: expect.objectContaining({ usedById: "employee-1", usedAt: expect.any(Date) }),
  }))
  expect(screen.queryByRole("button", { name: /canjear|marcar como usado/i })).not.toBeInTheDocument()
})

it.each([
  { stored: null, status: 400, outcome: "NOT_FOUND" },
  { stored: { ...coupon, usedAt: date }, status: 409, outcome: "USED" },
  { stored: { ...coupon, expiresAt: new Date(0) }, status: 410, outcome: "EXPIRED" },
  { stored: { ...coupon, sendStatus: "PENDING", expiresAt: null }, status: 400, outcome: "PENDING" },
])("returns $status for a coupon that is $outcome without recording a second redemption", async ({ stored, status, outcome }) => {
  db.coupon.findUnique.mockResolvedValue(stored)
  const result = await redeem(request("canjear", { code: coupon.code }))
  expect(result.status).toBe(status)
  expect(await result.json()).toMatchObject({ valid: false, status: outcome })
  expect(db.coupon.updateMany).not.toHaveBeenCalled()
})

it.each([["validar", validate], ["canjear", redeem]] as const)("%s rejects blank codes and reports a storage error", async (path, handler) => {
  const invalid = await handler(request(path, { code: " " }))
  expect(invalid.status).toBe(400)
  expect(await invalid.json()).toMatchObject({ valid: false, message: "Introduce un código" })
  expect(db.coupon.findUnique).not.toHaveBeenCalled()
  db.coupon.findUnique.mockRejectedValueOnce(new Error("Sin conexión"))
  expect((await handler(request(path, { code: coupon.code }))).status).toBe(500)
})
