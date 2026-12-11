import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { calculateFundFinal } from "@/lib/fund"
import { CurrentExpenseStatus } from "@/lib/database-enums"

export async function lockShiftFund(tx: Prisma.TransactionClient) {
  // The same lock is used when opening or closing a shift and adding funds.
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(6432101)`)
}

export async function recalculateShiftFundFinal(shiftId: string, db: Prisma.TransactionClient = prisma) {
  const shift = await db.shift.findUnique({ where: { id: shiftId }, select: { openingFund: true } })
  if (!shift) return null

  const expensesAgg = await db.expense.aggregate({ _sum: { amount: true }, where: { shiftId } })
  const currentExpensesAgg = await db.currentExpense.aggregate({ _sum: { amount: true }, where: { shiftId, status: { not: CurrentExpenseStatus.VOID } } })

  const closingFund = calculateFundFinal(
    shift.openingFund,
    [{ amount: expensesAgg._sum?.amount }],
    [{ amount: currentExpensesAgg._sum?.amount }],
  )
  return db.shift.update({ where: { id: shiftId }, data: { closingFund } })
}
