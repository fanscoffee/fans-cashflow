"use client"

import AppHeader from "@/components/app-header"
import CouponVerifier from "@/components/coupons/coupon-verifier"
import PendingCoupons from "@/components/coupons/pending-coupons"

export default function CouponsPage() {
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle="Cupones" />
      <main className="app-container app-content">
        <PendingCoupons />
        <CouponVerifier />
      </main>
    </div>
  )
}
