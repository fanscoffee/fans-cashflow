import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import type { PendingCoupon } from "@/types/order"
import CouponShareButton from "../coupon-share-button"

const coupon: PendingCoupon = {
  id: "coupon-1", code: "FANS-123", discountPercentage: 10, scheduledFor: "2026-10-04", sendStatus: "PENDING",
  lastError: null, clientName: "Ana López", clientPhone: "0033 600 000 001",
}

afterEach(() => vi.unstubAllGlobals())

it("copies the share text without activating a coupon until the user confirms", async () => {
  const user = userEvent.setup()
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", Object.create(navigator, {
    share: { value: undefined }, clipboard: { value: { writeText } },
  }))
  const fetchShare = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 409 })).mockResolvedValueOnce(Response.json({}))
  vi.stubGlobal("fetch", fetchShare)
  const onShared = vi.fn()
  render(<CouponShareButton coupon={coupon} onShared={onShared} />)

  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Abrir WhatsApp" })
  expect(new URL(link.href).searchParams.get("phone")).toBe("33600000001")
  await user.click(screen.getByRole("button", { name: "Compartir código" }))
  expect(await screen.findByRole("status")).toHaveTextContent("Mensaje copiado")
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/Hola, Ana López![\s\S]*10%[\s\S]*FANS-123/))
  expect(fetchShare).not.toHaveBeenCalled()
  const confirm = screen.getByRole("button", { name: "Marcar como compartido" })
  await user.click(confirm)
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo activar el cupón")
  expect(onShared).not.toHaveBeenCalled()
  await user.click(confirm)
  expect(onShared).toHaveBeenCalledOnce()
  expect(fetchShare).toHaveBeenLastCalledWith("/api/cupones/coupon-1/compartir", { method: "POST" })
})

it("does not activate after the native share is canceled", async () => {
  const user = userEvent.setup()
  const share = vi.fn().mockRejectedValue(new DOMException("Cancelado", "AbortError"))
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }))
  vi.stubGlobal("fetch", vi.fn())
  const onShared = vi.fn()
  render(<CouponShareButton coupon={coupon} onShared={onShared} />)
  await user.click(screen.getByRole("button", { name: "Compartir código" }))
  expect(share).toHaveBeenCalledOnce()
  expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  expect(fetch).not.toHaveBeenCalled()
  expect(onShared).not.toHaveBeenCalled()
})

it("offers the WhatsApp link when clipboard and native sharing are unavailable", async () => {
  vi.stubGlobal("navigator", Object.create(navigator, {
    share: { value: undefined }, clipboard: { value: undefined },
  }))
  const fetchShare = vi.fn().mockResolvedValue(Response.json({}))
  vi.stubGlobal("fetch", fetchShare)
  const onShared = vi.fn()
  render(<CouponShareButton coupon={{ ...coupon, clientPhone: "+33 600 000 001" }} onShared={onShared} />)
  fireEvent.click(screen.getByRole("button", { name: "Compartir código" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("Este dispositivo no permite compartir ni copiar el mensaje")
  expect(fetchShare).not.toHaveBeenCalled()
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Abrir WhatsApp" })
  expect(new URL(link.href).searchParams.get("phone")).toBe("33600000001")
  link.addEventListener("click", (event) => event.preventDefault(), { once: true })
  fireEvent.click(link)
  await waitFor(() => expect(onShared).toHaveBeenCalledOnce())
})
