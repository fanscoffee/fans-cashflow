import { Prisma } from "@/generated/prisma/client"
import { calculateFundFinal } from "@/lib/fund"
import { CurrentExpenseStatus } from "@/lib/database-enums"

export async function lockShiftFund(tx: Prisma.TransactionClient) {
  // The same lock is used when opening or closing a shift and adding funds.
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432101)`)
}

// The expense mutation and the fund recalculation share the transaction holding the fund lock.
export async function recalculateShiftFundFinal(shiftId: string, tx: Prisma.TransactionClient) {
  const shift = await tx.shift.findUnique({
    where: { id: shiftId },
    select: { openingFund: true, closingFund: true, createdAt: true },
  })
  if (!shift) return null

  const expensesAgg = await tx.expense.aggregate({ _sum: { amount: true }, where: { shiftId } })
  const currentExpensesAgg = await tx.currentExpense.aggregate({ _sum: { amount: true }, where: { shiftId, status: { not: CurrentExpenseStatus.VOID } } })

  const closingFund = calculateFundFinal(
    shift.openingFund,
    [{ amount: expensesAgg._sum?.amount }],
    [{ amount: currentExpensesAgg._sum?.amount }],
  )
  const difference = new Prisma.Decimal(closingFund).minus(shift.closingFund)
  const updated = await tx.shift.update({ where: { id: shiftId }, data: { closingFund } })

  if (!difference.isZero()) {
    // Shifts inherit the fund in creation order. Carry only the change so deposits and expenses stay intact.
    await tx.shift.updateMany({
      where: { createdAt: { gt: shift.createdAt } },
      data: {
        openingFund: { increment: difference },
        closingFund: { increment: difference },
      },
    })
  }
  return updated
}
