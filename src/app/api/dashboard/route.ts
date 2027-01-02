import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { toN, toFixed } from "@/lib/money"
import { CurrentExpenseStatus, UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"
import { registeredExpenseStatuses } from "@/lib/current-expenses"
import { calculateAccountingTotals, readOtherVatTaxes } from "@/lib/accounting-invoices"

// Las fuentes guardan importes con dos decimales; acumular céntimos mantiene
// el mismo total en tarjetas, series diarias, desglose y CSV.
const cents = (value: unknown) => Math.round(toN(value) * 100)
const euros = (value: number) => value / 100
const dateKey = (date: Date) => date.toISOString().slice(0, 10)
const formatDate = (date: Date) => date.toLocaleDateString("es-ES", { timeZone: "UTC" })

export const GET = withAuth(async (req, session) => {
  if (!hasAnyRole(session.user.role, [UserRole.ADMIN, UserRole.PARTNER])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const now = new Date()
  const month = searchParams.has("month") ? Number(searchParams.get("month")) : now.getMonth() + 1
  const year = searchParams.has("year") ? Number(searchParams.get("year")) : now.getFullYear()
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) {
    return NextResponse.json({ error: "Periodo no válido" }, { status: 400 })
  }

  const startDate = new Date(Date.UTC(year, month - 1, 1))
  const endDate = new Date(Date.UTC(year, month, 1))
  const period = { gte: startDate, lt: endDate }

  try {
    const [shifts, currentExpenses, accountingInvoices] = await Promise.all([
      prisma.shift.findMany({
        where: { date: period },
        include: {
          expenses: true,
          createdBy: { select: { name: true } },
        },
        orderBy: { date: "asc" },
      }),
      prisma.currentExpense.findMany({
        where: {
          accrualDate: period,
          status: { in: [...registeredExpenseStatuses, CurrentExpenseStatus.PAID, CurrentExpenseStatus.CLOSED] },
        },
        select: {
          shiftId: true, accrualDate: true, concept: true, amount: true,
          category: { select: { name: true } },
          requester: { select: { name: true } },
          shift: { select: { shift: true } },
        },
        orderBy: [{ accrualDate: "asc" }, { createdAt: "asc" }],
      }),
      // Toda captura de Gestoría es un gasto del mes de su fecha documental.
      // No filtrar por vínculo/conformidad ni sumar además la Invoice operativa.
      prisma.accountingInvoice.findMany({
        where: { date: period },
        select: {
          date: true, invoiceNumber: true, supplierOrCreditor: true, concept: true,
          exemptBase: true, base21: true, vat21: true, base10: true, vat10: true,
          base4: true, vat4: true, base2: true, vat2: true, otherVatTaxes: true,
          withholdingTax: true, createdBy: { select: { name: true } },
        },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      }),
    ])

    const dailyTotals = new Map<string, {
      revenue: number; operatingExpenses: number; accountingExpenses: number
      morning: number; afternoon: number
    }>()
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
    for (let day = 1; day <= daysInMonth; day++) {
      dailyTotals.set(dateKey(new Date(Date.UTC(year, month - 1, day))), {
        revenue: 0, operatingExpenses: 0, accountingExpenses: 0, morning: 0, afternoon: 0,
      })
    }

    type ExpenseRow = {
      date: Date; shift: string; concept: string; supplier: string
      amount: number; createdBy: string; source: string; invoiceNumber: string
    }
    const expenseRows: ExpenseRow[] = []
    const expensesBySupplier = new Map<string, number>()
    function addExpense(row: ExpenseRow, accounting = false) {
      expenseRows.push(row)
      const daily = dailyTotals.get(dateKey(row.date))!
      if (accounting) daily.accountingExpenses += row.amount
      else daily.operatingExpenses += row.amount
      expensesBySupplier.set(row.supplier, (expensesBySupplier.get(row.supplier) ?? 0) + row.amount)
    }

    let totalRevenue = 0
    let cashExpenses = 0
    let totalCurrentExpenses = 0
    let accountingExpenses = 0
    let morningRevenue = 0
    let afternoonRevenue = 0
    for (const shift of shifts) {
      const revenue = cents(shift.cash) + cents(shift.caixaBankAmount) + cents(shift.santanderAmount)
      const daily = dailyTotals.get(dateKey(shift.date))!
      daily.revenue += revenue
      totalRevenue += revenue
      if (shift.shift === "mañana") {
        daily.morning += revenue
        morningRevenue += revenue
      } else {
        daily.afternoon += revenue
        afternoonRevenue += revenue
      }

      const cashExpense = cents(shift.cashExpense)
      cashExpenses += cashExpense
      if (cashExpense !== 0) {
        addExpense({
          date: shift.date, shift: shift.shift, concept: "Gasto de efectivo del turno",
          supplier: "Caja (histórico)", amount: cashExpense, createdBy: shift.createdBy?.name || "",
          source: "Caja (histórico)", invoiceNumber: "",
        })
      }
      for (const expense of shift.expenses) {
        const amount = cents(expense.amount)
        cashExpenses += amount
        addExpense({
          date: shift.date, shift: shift.shift, concept: "", supplier: expense.supplier,
          amount, createdBy: shift.createdBy?.name || "", source: "Caja (histórico)", invoiceNumber: "",
        })
      }
    }
    for (const expense of currentExpenses) {
      const amount = cents(expense.amount)
      totalCurrentExpenses += amount
      addExpense({
        date: expense.accrualDate, shift: expense.shift?.shift || "", concept: expense.concept,
        supplier: `Gasto corriente · ${expense.category.name}`, amount,
        createdBy: expense.requester?.name || "", source: "Gastos corrientes", invoiceNumber: "",
      })
    }
    for (const invoice of accountingInvoices) {
      // Mismo cálculo que el listado de Gestoría, incluidos otros IVAs e IRPF;
      // no usar un invoiceTotal histórico desactualizado ni sumar impuestos otra vez.
      const amount = cents(calculateAccountingTotals({
        ...invoice, otherVatTaxes: readOtherVatTaxes(invoice.otherVatTaxes),
      }).invoiceTotal)
      accountingExpenses += amount
      addExpense({
        date: invoice.date, shift: "", concept: invoice.concept,
        supplier: invoice.supplierOrCreditor || "Gestoría · Sin proveedor", amount,
        createdBy: invoice.createdBy?.name || "", source: "Gestoría", invoiceNumber: invoice.invoiceNumber,
      }, true)
    }

    const totalExpenses = cashExpenses + totalCurrentExpenses + accountingExpenses
    const summary = {
      totalShifts: shifts.length,
      totalRevenue: euros(totalRevenue),
      totalExpenses: euros(totalExpenses),
      // Compatibilidad de API: en UI es «Resultado del mes», no beneficio fiscal.
      netProfit: euros(totalRevenue - totalExpenses),
    }
    const dailyData = Array.from(dailyTotals, ([date, totals]) => {
      const day = new Date(`${date}T00:00:00Z`).toLocaleDateString("es-ES", {
        day: "2-digit", month: "short", timeZone: "UTC",
      })
      return {
        date, day,
        revenue: euros(totals.revenue),
        expenses: euros(totals.operatingExpenses + totals.accountingExpenses),
        operatingExpenses: euros(totals.operatingExpenses),
        accountingExpenses: euros(totals.accountingExpenses),
        morning: euros(totals.morning), afternoon: euros(totals.afternoon),
        // Claves históricas para consumidores anteriores.
        dia: day, ingresos: euros(totals.revenue),
        gastos: euros(totals.operatingExpenses + totals.accountingExpenses),
        mañana: euros(totals.morning), tarde: euros(totals.afternoon),
      }
    })
    const shiftData = [
      { name: "Mañana", value: euros(morningRevenue) },
      { name: "Tarde", value: euros(afternoonRevenue) },
    ]
    const expenseData = Array.from(expensesBySupplier, ([supplier, total]) => ({
      supplier, proveedor: supplier, total: euros(total),
    })).sort((a, b) => b.total - a.total)
    const expenseSources = [
      { name: "Caja (histórico)", total: euros(cashExpenses) },
      { name: "Gastos corrientes", total: euros(totalCurrentExpenses) },
      { name: "Facturas de Gestoría", total: euros(accountingExpenses) },
    ]

    // Exportar turnos sigue siendo una vista de caja, no añade las facturas a
    // cada turno. Los gastos mensuales completos se detallan en el otro CSV.
    const expensesByShift = new Map<string, typeof currentExpenses>()
    for (const expense of currentExpenses) {
      if (!expense.shiftId) continue
      const expenses = expensesByShift.get(expense.shiftId) ?? []
      expenses.push(expense)
      expensesByShift.set(expense.shiftId, expenses)
    }
    const exportData = shifts.map((shift) => {
      const expenses = expensesByShift.get(shift.id) ?? []
      const shiftTotal = cents(shift.cashExpense)
        + shift.expenses.reduce((total, expense) => total + cents(expense.amount), 0)
        + expenses.reduce((total, expense) => total + cents(expense.amount), 0)
      return {
        fecha: formatDate(shift.date), turno: shift.shift, estado: shift.status,
        creadoPor: shift.createdBy?.name || "", fondoInicial: toN(shift.openingFund),
        efectivo: toN(shift.cash), caixa: toN(shift.caixaBankAmount), santander: toN(shift.santanderAmount),
        efectivoGasto: toN(shift.cashExpense), fondoFinal: toN(shift.closingFund),
        totalGastos: euros(shiftTotal),
        gastos: [
          ...(cents(shift.cashExpense) ? [`Caja: ${toFixed(shift.cashExpense)}`] : []),
          ...shift.expenses.map((expense) => `${expense.supplier}: ${toFixed(expense.amount)}`),
          ...expenses.map((expense) => `${expense.concept}: ${toFixed(expense.amount)}`),
        ].join("; "),
      }
    })
    const exportExpenses = expenseRows
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((row) => ({
        fecha: formatDate(row.date), turno: row.shift, concepto: row.concept,
        proveedor: row.supplier, importe: euros(row.amount), creadoPor: row.createdBy,
        origen: row.source, factura: row.invoiceNumber,
      }))

    return NextResponse.json({
      summary,
      resumen: {
        ...summary, totalTurnos: summary.totalShifts, totalIngresos: summary.totalRevenue,
        totalGastos: summary.totalExpenses, beneficioNeto: summary.netProfit,
      },
      dailyData, shiftData, turnoData: shiftData, expenseData, expenseSources, exportData, exportExpenses,
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    // Un origen ausente no debe presentarse como gasto cero ni resumen completo.
    return NextResponse.json({ error: "No se pudo cargar el resumen del mes" }, { status: 500 })
  }
})
