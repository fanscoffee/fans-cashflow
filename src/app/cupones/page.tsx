import AppHeader from "@/components/app-header"
import CouponVerifier from "@/components/coupons/coupon-verifier"
import PendingCoupons from "@/components/coupons/pending-coupons"
import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"

export default function CouponsPage() {
  const enabled = isCouponCapabilityEnabled()
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle="Cupones" />
      <main className="app-container app-content">
        {enabled ? (
          <>
            <PendingCoupons />
            <CouponVerifier />
          </>
        ) : (
          <p role="status">El módulo de cupones no está disponible para este cliente.</p>
        )}
      </main>
    </div>
  )
}
