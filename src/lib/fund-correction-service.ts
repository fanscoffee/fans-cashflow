import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { lockShiftFund } from "@/lib/shift-fund"
import { canCorrectFundAdditions, fundAdditionIdSchema, fundAmountSchema, fundCorrectionSchema, type FundCorrectionPreview } from "@/lib/fund-corrections"

export class FundCorrectionError extends Error {
  constructor(message: string, public readonly status = 400) { super(message) }
}

type Actor = { id: string; role: string }
type Database = Pick<Prisma.TransactionClient, "shift" | "fundAddition" | "fundAdditionCorrection">

// Las aportaciones originales son inmutables. Solo las rectificaciones aún no
// incorporadas se suman aparte; la FK registra su consumo, no un corte horario.
export async function pendingFundCorrections(db: Database) {
  const result = await db.fundAdditionCorrection.aggregate({
    where: { appliedShiftId: null }, _sum: { difference: true },
  })
  return new Prisma.Decimal(result._sum.difference ?? 0)
}

export async function consumeFundCorrections(db: Database, shiftId: string) {
  await db.fundAdditionCorrection.updateMany({
    where: { appliedShiftId: null }, data: { appliedShiftId: shiftId },
  })
}

export async function readCurrentFund(db: Database) {
  const openShift = await db.shift.findFirst({ where: { status: "ABIERTO" } })
  if (openShift) return { fund: new Prisma.Decimal(openShift.closingFund), openShift }
  const lastShift = await db.shift.findFirst({ orderBy: { createdAt: "desc" } })
  const sinceDate = lastShift?.closedAt ?? lastShift?.createdAt ?? new Date(0)
  const [additions, corrections] = await Promise.all([
    db.fundAddition.aggregate({ _sum: { amount: true }, where: { createdAt: { gt: sinceDate } } }),
    pendingFundCorrections(db),
  ])
  return {
    fund: new Prisma.Decimal(lastShift?.closingFund ?? 0).plus(additions._sum.amount ?? 0).plus(corrections),
    openShift: null,
  }
}

async function preview(db: Database, additionId: string, amount: number) {
  const addition = await db.fundAddition.findUnique({
    where: { id: additionId }, include: { corrections: { orderBy: { revision: "desc" }, take: 1 } },
  })
  if (!addition) throw new FundCorrectionError("Aportación no encontrada", 404)
  const latest = addition.corrections[0]
  const previous = new Prisma.Decimal(latest?.amount ?? addition.amount)
  const difference = new Prisma.Decimal(amount).minus(previous)
  const state = await readCurrentFund(db)
  const resultingFund = state.fund.plus(difference)
  const limit = new Prisma.Decimal("99999999.99")
  if (resultingFund.abs().gt(limit) || (state.openShift && new Prisma.Decimal(state.openShift.openingFund).plus(difference).abs().gt(limit))) {
    throw new FundCorrectionError("La corrección excede el límite del fondo")
  }
  const result: FundCorrectionPreview = {
    additionId, revision: latest?.revision ?? 0, previousAmount: previous.toNumber(),
    amount, difference: difference.toNumber(), fund: state.fund.toNumber(), resultingFund: resultingFund.toNumber(),
    openShift: state.openShift ? { id: state.openShift.id, date: state.openShift.date.toISOString().slice(0, 10), shift: state.openShift.shift } : null,
  }
  return { result, difference }
}

export async function previewFundCorrection(actor: Actor, additionId: string, amount: number) {
  if (!canCorrectFundAdditions(actor.role)) throw new FundCorrectionError("No autorizado", 403)
  fundAdditionIdSchema.parse(additionId)
  fundAmountSchema.parse(amount)
  return prisma.$transaction(async (tx) => {
    const value = await preview(tx, additionId, amount)
    if (value.difference.isZero()) throw new FundCorrectionError("El importe nuevo coincide con el actual")
    return value.result
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
  })
}

export async function correctFundAddition(actor: Actor, additionId: string, body: unknown) {
  if (!canCorrectFundAdditions(actor.role)) throw new FundCorrectionError("No autorizado", 403)
  fundAdditionIdSchema.parse(additionId)
  const input = fundCorrectionSchema.parse(body)
  return prisma.$transaction(async (tx) => {
    await lockShiftFund(tx)
    const { result, difference } = await preview(tx, additionId, input.amount)
    if (result.revision !== input.expectedRevision || !new Prisma.Decimal(result.previousAmount).eq(input.expectedAmount)) {
      throw new FundCorrectionError("La aportación ha cambiado. Recarga y revisa de nuevo la corrección.", 409)
    }
    if (difference.isZero()) throw new FundCorrectionError("El importe nuevo coincide con el actual")
    if (result.openShift?.id !== (input.expectedImpact.openShiftId ?? undefined) ||
      !new Prisma.Decimal(result.fund).eq(input.expectedImpact.fund)) {
      throw new FundCorrectionError("El fondo o el turno ha cambiado. Revisa de nuevo el impacto antes de confirmar.", 409)
    }
    const correction = await tx.fundAdditionCorrection.create({
      data: {
        fundAdditionId: additionId, revision: result.revision + 1,
        previousAmount: result.previousAmount, amount: input.amount, difference,
        reason: input.reason, createdById: actor.id, appliedShiftId: result.openShift?.id ?? null,
      },
    })
    if (result.openShift) {
      await tx.shift.update({
        where: { id: result.openShift.id },
        data: { openingFund: { increment: difference }, closingFund: { increment: difference } },
      })
    }
    await tx.auditEvent.create({
      data: {
        actorId: actor.id, action: "FUND_ADDITION_CORRECTED", recordType: "FundAddition", recordId: additionId,
        reason: input.reason,
        before: { amount: result.previousAmount, revision: result.revision, fund: result.fund },
        after: { correctionId: correction.id, amount: input.amount, revision: correction.revision,
          difference: result.difference, fund: result.resultingFund, appliedShiftId: result.openShift?.id ?? null },
      },
    })
    return { ...result, revision: correction.revision, correctionId: correction.id }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 })
}
