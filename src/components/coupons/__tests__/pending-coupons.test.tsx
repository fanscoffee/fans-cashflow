import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import type { PendingCoupon } from "@/types/order"
import PendingCoupons from "../pending-coupons"

const coupon: PendingCoupon = {
  id: "coupon-1", code: "FANS-123", discountPercentage: 10, scheduledFor: "2026-10-04",
  sendStatus: "PENDING", lastError: null, clientName: "ANA LÓPEZ", clientPhone: "600 000 001",
}

afterEach(() => vi.unstubAllGlobals())

it("lists pending coupons and removes only the coupon successfully shared", async () => {
  const user = userEvent.setup()
  const share = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }))
  const secondCoupon = { ...coupon, id: "coupon-2", code: "FANS-456", clientName: "Luis", clientPhone: "600 000 002" }
  const fetchCoupons = vi.fn()
    .mockResolvedValueOnce(Response.json({ canManageCoupons: true, coupons: [coupon, secondCoupon] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({}))
  vi.stubGlobal("fetch", fetchCoupons)
  render(<PendingCoupons />)

  expect(await screen.findByText(coupon.code)).toBeInTheDocument()
  expect(screen.getByText(coupon.clientPhone)).toBeInTheDocument()
  await user.click(screen.getAllByRole("button", { name: "Compartir código" })[0])

  expect(share).toHaveBeenCalledWith({ text: expect.stringMatching(/Hola, Ana López![\s\S]*FANS-123/) })
  expect(fetchCoupons).toHaveBeenNthCalledWith(2, "/api/cupones/coupon-1/compartir", { method: "POST" })
  expect(screen.queryByText(coupon.code)).not.toBeInTheDocument()
  expect(screen.getByText(secondCoupon.code)).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Compartir código" }))
  expect(screen.queryByRole("heading", { name: "Cupones por compartir" })).not.toBeInTheDocument()
})

it.each([
  ["the user cannot manage them", () => Response.json({ canManageCoupons: false, coupons: [coupon] })],
  ["there are no pending coupons", () => Response.json({ canManageCoupons: true })],
  ["the endpoint rejects access", () => new Response(null, { status: 403 })],
  ["the request fails", () => { throw new Error("Sin conexión") }],
])("does not display coupons when %s", async (_reason, response) => {
  const fetchCoupons = vi.fn(async () => response())
  vi.stubGlobal("fetch", fetchCoupons)
  const { container } = render(<PendingCoupons />)

  await act(async () => {
    await Promise.allSettled(fetchCoupons.mock.results.map(({ value }) => value))
  })

  expect(fetchCoupons).toHaveBeenCalledWith("/api/cupones/pendientes")
  expect(container).toBeEmptyDOMElement()
})
