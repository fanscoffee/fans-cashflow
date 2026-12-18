import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import type { OrderCoupon } from "@/types/order"
import OrderCouponBadge from "../order-coupon-badge"

const coupon: OrderCoupon = {
  code: "FANS-123", discountPercentage: 10, scheduledFor: "2026-10-04",
  sendStatus: "PENDING", sentAt: null, expiresAt: null, usedAt: null,
}

it.each([
  { sendStatus: "PENDING", usedAt: null, label: "Cupón por compartir", showsCode: false },
  { sendStatus: "FAILED", usedAt: null, label: "Cupón por compartir", showsCode: false },
  { sendStatus: "SENT", usedAt: null, label: "Cupón compartido", showsCode: true },
  { sendStatus: "SENT", usedAt: "2026-10-05", label: "Cupón usado", showsCode: false },
] as const)("shows $label for a $sendStatus coupon (redeemed: $usedAt)", ({ label, showsCode, sendStatus, usedAt }) => {
  render(<OrderCouponBadge coupon={{ ...coupon, sendStatus, usedAt }} />)
  expect(screen.getByTitle(coupon.code)).toHaveTextContent(label)
  if (showsCode) expect(screen.getByText(coupon.code)).toBeInTheDocument()
  else expect(screen.queryByText(coupon.code)).not.toBeInTheDocument()
})

it("does not render a badge for orders without a coupon", () => {
  const { container } = render(<OrderCouponBadge />)
  expect(container).toBeEmptyDOMElement()
})
