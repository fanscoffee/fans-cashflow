import type {
  CouponLookupRecord, CouponOrderDetails, CouponRepository, CouponSendStatus,
} from "../../src/modules/coupons"

interface StoredCoupon extends CouponLookupRecord {
  id: string
  orderId: string
  scheduledFor: Date
  lastError: string | null
}

/** Example only. Production adapters must provide database atomicity/uniqueness. */
export function createMemoryCouponRepository(orders: ReadonlyMap<string, CouponOrderDetails>) {
  const rows = new Map<string, StoredCoupon>()
  const byCode = (code: string) => [...rows.values()].find((row) => row.code === code)
  const shareable = (status: CouponSendStatus) => ["PENDING", "SENDING", "FAILED"].includes(status)
  const pending = () => [...rows.values()].filter((row) => !row.usedAt && row.order.isDelivered && shareable(row.sendStatus))
  const get = (id: string) => {
    const row = rows.get(id)
    if (!row) throw new Error("Cupón inexistente")
    return row
  }
  const repository: CouponRepository = {
    async findByCode(code) {
      const row = byCode(code)
      return row ? { ...row } : null
    },
    async redeemIfActive(code, userId, now) {
      const row = byCode(code)
      if (!row || row.usedAt || row.sendStatus !== "SENT" || !row.expiresAt || row.expiresAt <= now) return false
      row.usedAt = now
      row.usedBy = { name: null, email: "", role: userId }
      return true
    },
    async findForSharing(id) {
      const row = rows.get(id)
      return row ? { ...row } : null
    },
    async activateIfShareable(id, sentAt, expiresAt) {
      const row = rows.get(id)
      if (!row || row.usedAt || !shareable(row.sendStatus)) return false
      Object.assign(row, { sendStatus: "SENT", sentAt, expiresAt })
      return true
    },
    async countPending() { return pending().length },
    async listPending() {
      return pending().map((row) => ({
        id: row.id, code: row.code, discountPercentage: row.discountPercentage,
        scheduledFor: row.scheduledFor, sendStatus: row.sendStatus, lastError: row.lastError,
        clientName: row.order.clientName, clientPhone: row.order.clientPhone,
      }))
    },
    async findByOrder(orderId) {
      return [...rows.values()].find((row) => row.orderId === orderId) ?? null
    },
    async codeExists(code) { return Boolean(byCode(code)) },
    async reschedule(id, deliveredAt) {
      const row = get(id)
      Object.assign(row, { scheduledFor: deliveredAt, sendStatus: "PENDING" })
      return row
    },
    async create(input) {
      const order = orders.get(input.orderId)
      if (!order) throw new Error("Falta el origen de entrega")
      if (byCode(input.code) || [...rows.values()].some((row) => row.orderId === input.orderId)) {
        throw new Error("Cupón duplicado")
      }
      const row: StoredCoupon = {
        ...input, id: `coupon-${rows.size + 1}`, order, sendStatus: "PENDING",
        sentAt: null, expiresAt: null, usedAt: null, usedBy: null, lastError: null,
      }
      rows.set(row.id, row)
      return row
    },
  }
  return { repository, rows }
}
