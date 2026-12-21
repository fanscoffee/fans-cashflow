"use client"

import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"
import { useState } from "react"

interface CouponResult {
  valid: boolean
  status: string
  message: string
  coupon?: {
    code: string
    clientName: string
    discountPercentage: number
    sentAt: string | null
    expiresAt: string | null
    usedAt: string | null
    usedBy: {
      name: string | null
      email: string
      role: string
    } | null
    order: {
      id: string
      clientName: string
      clientPhone: string
      deliveryDate: string
      deliveryLocation: string | null
      comment: string | null
      isPaid: boolean
      isDelivered: boolean
      deliveredAt: string | null
      createdAt: string
    }
  }
}

function resultStyle(result: CouponResult) {
  if (result.status === "VALID") return "ui-notice-success"
  if (result.status === "USED" || result.status === "EXPIRED") return "ui-notice-warning"
  return "ui-notice-error"
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "No disponible"
  return new Date(value).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })
}

export default function CouponVerifier() {
  const [code, setCode] = useState("")
  const [result, setResult] = useState<CouponResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [redeeming, setRedeeming] = useState(false)

  async function checkCoupon() {
    setChecking(true)
    setResult(null)
    try {
      const response = await fetch("/api/cupones/validar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      })
      const data = (await response.json()) as CouponResult
      setResult(data)
    } catch {
      setResult({ valid: false, status: "ERROR", message: "No se pudo conectar con el servidor." })
    } finally {
      setChecking(false)
    }
  }

  async function redeemCoupon() {
    setRedeeming(true)
    try {
      const response = await fetch("/api/cupones/canjear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      })
      const data = (await response.json()) as CouponResult
      setResult(data)
    } catch {
      setResult({ valid: false, status: "ERROR", message: "No se pudo conectar con el servidor." })
    } finally {
      setRedeeming(false)
    }
  }

  const canRedeem = isCouponCapabilityEnabled("coupons.redeem") && result?.valid && result.status === "VALID"

  return (
    <section className="ui-panel">
      <div className="max-w-xl">
        <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Promociones</p>
        <h2 className="mt-1 text-lg font-semibold text-gray-900">Verificar cupón</h2>
        <p className="mt-1 text-sm text-gray-600">
          Introduce el código que trae el cliente. Comprueba que siga vigente y márcalo como usado al aplicarlo.
        </p>

        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            if (code.trim() && !checking) void checkCoupon()
          }}
        >
          <label className="sr-only" htmlFor="coupon-code">Código de cupón</label>
          <input
            id="coupon-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value)
              setResult(null)
            }}
            placeholder="A7K9"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 font-mono tracking-wide placeholder:font-sans placeholder:tracking-normal"
          />
          <button
            type="submit"
            disabled={!code.trim() || checking || redeeming}
            className="ui-button ui-button-primary"
          >
            {checking ? "Comprobando..." : "Comprobar"}
          </button>
        </form>

        {result && (
          <div className={`ui-notice mt-4 ${resultStyle(result)}`} aria-live="polite">
            <p className="font-semibold">{result.message}</p>
            {result.coupon && (
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <span className="block text-xs opacity-70">Cliente</span>
                  <span className="font-medium">{result.coupon.clientName}</span>
                </div>
                <div>
                  <span className="block text-xs opacity-70">Descuento</span>
                  <span className="font-medium">{result.coupon.discountPercentage}%</span>
                </div>
                <div>
                  <span className="block text-xs opacity-70">Caduca el</span>
                  <span className="font-medium">
                    {result.coupon.expiresAt ? new Date(result.coupon.expiresAt).toLocaleDateString("es-ES") : "No disponible"}
                  </span>
                </div>
              </div>
            )}
            {result.status === "USED" && result.coupon && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-white/60 p-3 text-sm">
                <p className="font-semibold">Primer canje</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs opacity-70">Código</span>
                    <span className="font-mono font-medium">{result.coupon.code}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Compartido</span>
                    <span className="font-medium">{formatDateTime(result.coupon.sentAt)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Canjeado el</span>
                    <span className="font-medium">{formatDateTime(result.coupon.usedAt)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Canjeado por</span>
                    <span className="font-medium">
                      {result.coupon.usedBy?.name || result.coupon.usedBy?.email || "Usuario no disponible"}
                    </span>
                    {result.coupon.usedBy && (
                      <span className="block text-xs opacity-70">
                        {result.coupon.usedBy.email} · {result.coupon.usedBy.role}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
            {result.status === "EXPIRED" && result.coupon && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-white/60 p-3 text-sm">
                <p className="font-semibold">Encargo asociado</p>
                <p className="mt-1 text-xs opacity-70">La caducidad se calcula desde el momento en que se compartió el cupón, no desde la fecha del encargo.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs opacity-70">Referencia</span>
                    <span className="font-mono font-medium">{result.coupon.order.id}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Código</span>
                    <span className="font-mono font-medium">{result.coupon.code}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Cliente</span>
                    <span className="font-medium">{result.coupon.order.clientName}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Teléfono</span>
                    <span className="font-medium">{result.coupon.order.clientPhone}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Compartido el</span>
                    <span className="font-medium">{formatDateTime(result.coupon.sentAt)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Caducó el</span>
                    <span className="font-medium">{formatDateTime(result.coupon.expiresAt)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Pedido creado</span>
                    <span className="font-medium">{formatDateTime(result.coupon.order.createdAt)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Entrega prevista</span>
                    <span className="font-medium">{formatDateTime(result.coupon.order.deliveryDate)}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Entregado</span>
                    <span className="font-medium">
                      {result.coupon.order.isDelivered
                        ? formatDateTime(result.coupon.order.deliveredAt)
                        : "Aún no entregado"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Lugar de entrega</span>
                    <span className="font-medium">{result.coupon.order.deliveryLocation || "No indicado"}</span>
                  </div>
                  <div>
                    <span className="block text-xs opacity-70">Pago</span>
                    <span className="font-medium">{result.coupon.order.isPaid ? "Pagado" : "Pendiente"}</span>
                  </div>
                  {result.coupon.order.comment && (
                    <div className="sm:col-span-2">
                      <span className="block text-xs opacity-70">Comentario</span>
                      <span className="font-medium">{result.coupon.order.comment}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            {canRedeem && (
              <button
                type="button"
                onClick={() => void redeemCoupon()}
                disabled={redeeming}
                className="ui-button ui-button-success mt-4"
              >
                {redeeming ? "Marcando..." : "Marcar como usado"}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
