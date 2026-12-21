import type { Prisma } from "@/generated/prisma/client"
import { CouponSendStatus } from "@/lib/database-enums"
import type { CouponRepository } from "@/modules/coupons"

type CouponDatabase = Pick<Prisma.TransactionClient, "coupon">
const shareableStatuses = [CouponSendStatus.PENDING, CouponSendStatus.SENDING, CouponSendStatus.FAILED]
const pendingWhere = {
  usedAt: null,
  sendStatus: { in: shareableStatuses },
  order: { isDelivered: true },
}

/** Pass the transaction-scoped client when issuing during order delivery. */
export function createCouponPrismaRepository(db: CouponDatabase): CouponRepository {
  return {
    findByCode(code) {
      return db.coupon.findUnique({
        where: { code },
        include: {
          order: {
            select: {
              id: true, clientName: true, clientPhone: true, deliveryDate: true,
              deliveryLocation: true, comment: true, isPaid: true, isDelivered: true,
              deliveredAt: true, createdAt: true,
            },
          },
          usedBy: { select: { name: true, email: true, role: true } },
        },
      })
    },
    async redeemIfActive(code, userId, now) {
      const result = await db.coupon.updateMany({
        where: { code, sendStatus: CouponSendStatus.SENT, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now, usedById: userId },
      })
      return result.count === 1
    },
    findForSharing(id) {
      return db.coupon.findUnique({
        where: { id },
        select: {
          id: true, sendStatus: true, sentAt: true, expiresAt: true, usedAt: true,
          order: { select: { isDelivered: true } },
        },
      })
    },
    async activateIfShareable(id, sentAt, expiresAt) {
      const result = await db.coupon.updateMany({
        where: { id, usedAt: null, sendStatus: { in: shareableStatuses } },
        data: { sendStatus: CouponSendStatus.SENT, sentAt, expiresAt, nextAttemptAt: null, lastError: null },
      })
      return result.count === 1
    },
    countPending: () => db.coupon.count({ where: pendingWhere }),
    async listPending() {
      const coupons = await db.coupon.findMany({
        where: pendingWhere,
        select: {
          id: true, code: true, discountPercentage: true, scheduledFor: true,
          sendStatus: true, lastError: true,
          order: { select: { clientName: true, clientPhone: true } },
        },
        orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
      })
      return coupons.map(({ order, ...coupon }) => ({
        ...coupon, clientName: order.clientName, clientPhone: order.clientPhone,
      }))
    },
    findByOrder: (orderId) => db.coupon.findUnique({ where: { orderId } }),
    async codeExists(code) {
      return Boolean(await db.coupon.findUnique({ where: { code }, select: { id: true } }))
    },
    reschedule(id, deliveredAt) {
      return db.coupon.update({
        where: { id },
        data: { scheduledFor: deliveredAt, nextAttemptAt: null, sendStatus: CouponSendStatus.PENDING, lastError: null },
      })
    },
    create(input) {
      return db.coupon.create({ data: { ...input, nextAttemptAt: null } })
    },
  }
}
