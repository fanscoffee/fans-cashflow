import type { CouponDetails, CouponLookupRecord, CouponLookupResult, CouponModuleOptions } from "./contracts"

export const COUPON_VALIDITY_DAYS = 15
const shareableStatuses = ["PENDING", "SENDING", "FAILED"]

export function expireCouponAt(sentAt: Date) {
  return new Date(sentAt.getTime() + COUPON_VALIDITY_DAYS * 24 * 60 * 60 * 1000)
}

export function normalizeCouponCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "")
}

export class CouponError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message)
    this.name = "CouponError"
  }
}

function details(coupon: CouponLookupRecord): CouponDetails {
  return {
    code: coupon.code,
    clientName: coupon.order.clientName,
    discountPercentage: coupon.discountPercentage,
    sentAt: coupon.sentAt,
    expiresAt: coupon.expiresAt,
    usedAt: coupon.usedAt,
    usedBy: coupon.usedBy
      ? { name: coupon.usedBy.name, email: coupon.usedBy.email, role: coupon.usedBy.role }
      : null,
    order: coupon.order,
  }
}

export function createCouponModule(options: CouponModuleOptions) {
  const { repository, requireCapability, generateCode, discountPercentage } = options
  const clock = options.now ?? (() => new Date())
  if (!Number.isInteger(discountPercentage) || discountPercentage <= 0 || discountPercentage > 100) {
    throw new Error("El descuento debe ser un entero entre 1 y 100")
  }

  async function lookup(code: string, now = clock()): Promise<CouponLookupResult> {
    requireCapability("coupons.access")
    const normalized = normalizeCouponCode(code)
    const coupon = normalized ? await repository.findByCode(normalized) : null
    if (!coupon) return { valid: false, status: "NOT_FOUND", message: "Código no válido." }
    if (coupon.usedAt) {
      return {
        valid: false, status: "USED",
        message: "Este código ya ha sido utilizado. Estos son los datos de su primer canje:",
        coupon: details(coupon),
      }
    }
    if (coupon.sendStatus !== "SENT" || !coupon.sentAt || !coupon.expiresAt) {
      return {
        valid: false, status: "PENDING",
        message: "Este código todavía no está activo porque aún no se ha compartido.",
      }
    }
    if (coupon.expiresAt <= now) {
      return {
        valid: false, status: "EXPIRED",
        message: `Este código ha caducado porque han pasado ${COUPON_VALIDITY_DAYS} días desde que se compartió. Estos son los datos del encargo asociado:`,
        coupon: details(coupon),
      }
    }
    return {
      valid: true, status: "VALID", message: "Código válido.",
      coupon: { ...details(coupon), sentAt: coupon.sentAt, expiresAt: coupon.expiresAt },
    }
  }

  return {
    lookup,
    async redeem(code: string, userId: string, now = clock()) {
      requireCapability("coupons.redeem")
      if (!userId) throw new CouponError("No autorizado", 401, "UNAUTHENTICATED")
      const result = await lookup(code, now)
      if (!result.valid) return result
      if (!await repository.redeemIfActive(result.coupon.code, userId, now)) return lookup(code, clock())
      return {
        valid: true as const, status: "REDEEMED" as const,
        message: "Código canjeado correctamente.", coupon: result.coupon,
      }
    },
    async pending(canManage: boolean) {
      requireCapability("coupons.access")
      if (!canManage) return { canManageCoupons: false, count: await repository.countPending(), coupons: [] }
      const coupons = await repository.listPending()
      return { canManageCoupons: true, count: coupons.length, coupons }
    },
    async share(id: string, canManage: boolean) {
      requireCapability("coupons.access")
      requireCapability("coupons.share")
      if (!canManage) throw new CouponError("No autorizado", 403, "FORBIDDEN")
      const coupon = await repository.findForSharing(id)
      if (!coupon) throw new CouponError("Cupón no encontrado", 404, "NOT_FOUND")
      if (coupon.usedAt) throw new CouponError("El cupón ya fue utilizado", 409, "USED")
      if (!coupon.order.isDelivered) throw new CouponError("El encargo aún no está entregado", 409, "NOT_DELIVERED")
      if (coupon.sendStatus === "SENT" && coupon.sentAt && coupon.expiresAt) {
        return { id: coupon.id, sentAt: coupon.sentAt, expiresAt: coupon.expiresAt }
      }
      if (!shareableStatuses.includes(coupon.sendStatus)) {
        throw new CouponError("El cupón no se puede compartir", 409, "NOT_SHAREABLE")
      }
      const sentAt = clock()
      const expiresAt = expireCouponAt(sentAt)
      if (!await repository.activateIfShareable(id, sentAt, expiresAt)) {
        throw new CouponError("El cupón cambió mientras se compartía", 409, "CONCURRENT_CHANGE")
      }
      return { id, sentAt, expiresAt }
    },
    async issueForOrder(input: { orderId: string; deliveredAt: Date }) {
      requireCapability("coupons.access")
      requireCapability("coupons.issue")
      const existing = await repository.findByOrder(input.orderId)
      if (existing) {
        if (!existing.sentAt && !existing.usedAt && existing.sendStatus !== "SENDING") {
          return repository.reschedule(existing.id, input.deliveredAt)
        }
        return existing
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const code = generateCode()
        if (!await repository.codeExists(code)) {
          return repository.create({ code, orderId: input.orderId, discountPercentage, scheduledFor: input.deliveredAt })
        }
      }
      throw new Error("No se pudo generar un código de cupón único")
    },
  }
}
