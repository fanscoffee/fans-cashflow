import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import Dashboard from "../dashboard"
import { MONTH_NAMES } from "@/lib/constants"
import { downloadBlob, downloadCSV } from "@/lib/csv"

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: { user: { id: "1", email: "test@test.com", name: "Test User", role: "ADMIN" } },
    status: "authenticated",
  }),
}))

vi.mock("@/lib/csv", () => ({
  downloadBlob: vi.fn(),
  downloadCSV: vi.fn(),
}))

// Comprobar datos/series sin depender de las dimensiones SVG de jsdom.
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  BarChart: ({ data, children }: { data: unknown; children: ReactNode }) =>
    <div data-testid="bar-chart" data-chart={JSON.stringify(data)}>{children}</div>,
  Bar: ({ dataKey, stackId, name }: { dataKey: string; stackId?: string; name: string }) =>
    <span data-testid="bar-series" data-key={dataKey} data-stack={stackId} aria-label={name} />,
  PieChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Pie: () => null, Cell: () => null, XAxis: () => null, YAxis: () => null,
  CartesianGrid: () => null, Tooltip: () => null, Legend: () => null,
}))

const mockDashboardData = {
  summary: { totalShifts: 10, totalRevenue: 5000, totalExpenses: 2000, netProfit: 3000 },
  dailyData: [{ day: "22/07", revenue: 500, expenses: 200, morning: 300, afternoon: 200 }],
  shiftData: [{ name: "Mañana", value: 3000 }],
  expenseData: [{ supplier: "Proveedor A", total: 500 }],
  exportData: [{ date: "22/07", shift: "mañana", status: "CERRADO", createdBy: "Juan", openingFund: 200, cash: 500, caixaBankAmount: 100, santanderAmount: 50, cashExpense: 50, closingFund: 300, totalExpenses: 50, expenses: "Frutas: 50" }],
  exportExpenses: [{ fecha: "22/07", turno: "mañana", concepto: "Compra de fruta", proveedor: "Frutas", importe: 50, creadoPor: "Juan" }],
}

const mockSalesInventoryData = {
  state: "OK",
  counts: {
    current: { id: "actual", countedAt: "2026-07-31T00:00:00.000Z" },
    previous: { id: "anterior", countedAt: "2026-06-30T00:00:00.000Z" },
  },
  summary: {
    theoreticalSales: 1200,
    actualSales: 1300,
    variance: 100,
    variancePct: 8.33,
    shiftsWithClose: 5,
    shiftsWithoutClose: 0,
    productsValued: 3,
    pendingProducts: 0,
    inventoryAdjustments: 0,
  },
  warnings: [],
}

const server = setupServer(
  http.get("/api/dashboard", () => HttpResponse.json(mockDashboardData)),
  http.get("/api/dashboard/venta-inventario", () => HttpResponse.json(mockSalesInventoryData)),
  http.get("/api/dashboard/export-gestoria", () => new HttpResponse(new Uint8Array([80, 75, 3, 4]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } })),
)

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe("Dashboard", () => {
  it("shows loading state initially", () => {
    render(<Dashboard />)
    expect(screen.getByText("Cargando dashboard...")).toBeInTheDocument()
  })

  it("renders summary cards after loading", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Turnos")).toBeInTheDocument()
    })
    expect(screen.getByText("10")).toBeInTheDocument()
    expect(screen.getByText("5000.00 €")).toBeInTheDocument()
  })

  it("shows the no-data message on an empty response", async () => {
    server.use(http.get("/api/dashboard", () => HttpResponse.json(null)))
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("No hay datos disponibles")).toBeInTheDocument()
    })
  })

  it("renders month and year selects", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Turnos")).toBeInTheDocument()
    })
    const currentMonth = MONTH_NAMES[new Date().getMonth()]
    const currentYear = String(new Date().getFullYear())
    expect(screen.getByDisplayValue(currentMonth)).toBeInTheDocument()
    expect(screen.getByDisplayValue(currentYear)).toBeInTheDocument()
  })

  it("renders expense table when expenseData exists", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Proveedor A")).toBeInTheDocument()
    })
    expect(screen.getByText("500.00 €")).toBeInTheDocument()
  })

  it("shows export buttons for ADMIN", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Exportar Turnos")).toBeInTheDocument()
    })
    expect(screen.getByText("Exportar Gastos")).toBeInTheDocument()
  })

  it("includes the expense concept when exporting expenses", async () => {
    vi.mocked(downloadCSV).mockClear()
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Exportar Gastos")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText("Exportar Gastos"))

    expect(downloadCSV).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ concepto: "Compra de fruta" })]),
      expect.stringMatching(/^fans-cashflow-gastos-\d{4}-\d{2}\.csv$/),
    )
  })

  it("exports the selected period for accounting", async () => {
    vi.mocked(downloadBlob).mockClear()
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Exportar Gestoria")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText("Exportar Gestoria"))

    await waitFor(() => {
      expect(downloadBlob).toHaveBeenCalled()
    })
    const filename = vi.mocked(downloadBlob).mock.calls[0]?.[1]
    expect(filename).toBe(`fans-cashflow-gestoria-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}.xlsx`)
  })

  it("disables export buttons when no export data", async () => {
    server.use(http.get("/api/dashboard", () => HttpResponse.json({ ...mockDashboardData, exportData: [], exportExpenses: [] })))
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Exportar Turnos")).toBeInTheDocument()
    })
    expect(screen.getByText("Exportar Turnos")).toBeDisabled()
    expect(screen.getByText("Exportar Gastos")).toBeDisabled()
    expect(screen.getByText("Exportar Gestoria")).not.toBeDisabled()
  })

  it("renders summary with negative profit", async () => {
    server.use(http.get("/api/dashboard", () => HttpResponse.json({ ...mockDashboardData, summary: { ...mockDashboardData.summary, netProfit: -500 } })))
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("-500.00 €")).toBeInTheDocument()
    })
  })

  it("allows month change", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Turnos")).toBeInTheDocument()
    })
    const currentMonthIndex = new Date().getMonth()
    const monthSelect = screen.getByDisplayValue(MONTH_NAMES[currentMonthIndex])
    const target = String(currentMonthIndex === 0 ? 2 : 1)
    fireEvent.change(monthSelect, { target: { value: target } })
    expect((monthSelect as HTMLSelectElement).value).toBe(target)
  })

  it("allows year change", async () => {
    render(<Dashboard />)
    await waitFor(() => {
      expect(screen.getByText("Turnos")).toBeInTheDocument()
    })
    const currentYear = new Date().getFullYear()
    const yearSelect = screen.getByDisplayValue(String(currentYear))
    const targetYear = String(currentYear - 1)
    fireEvent.change(yearSelect, { target: { value: targetYear } })
    expect((yearSelect as HTMLSelectElement).value).toBe(targetYear)
  })

  it("shows Gestoría in monthly sources and stacks it once with other daily expenses", async () => {
    server.use(http.get("/api/dashboard", () => HttpResponse.json({
      ...mockDashboardData,
      summary: { totalShifts: 0, totalRevenue: 0, totalExpenses: 450, netProfit: -450 },
      dailyData: [{
        day: "10 jul", revenue: 0, expenses: 450, operatingExpenses: 50, accountingExpenses: 400,
        morning: 0, afternoon: 0,
      }],
      expenseSources: [
        { name: "Caja (histórico)", total: 0 },
        { name: "Gastos corrientes", total: 50 },
        { name: "Facturas de Gestoría", total: 400 },
      ],
      exportExpenses: [{ origen: "Gestoría", factura: "JUL-01", importe: 400 }],
    })))
    render(<Dashboard />)
    const breakdown = await screen.findByRole("region", { name: "Gastos del mes por origen" })
    expect(within(breakdown).getByText("Facturas de Gestoría")).toBeInTheDocument()
    expect(within(breakdown).getByText("400.00 €")).toBeInTheDocument()
    expect(screen.getByText("Resultado del mes")).toBeInTheDocument()
    expect(screen.queryByText("Beneficio Neto")).not.toBeInTheDocument()
    expect(screen.getByText("450.00 €")).toBeInTheDocument()
    expect(screen.getByText(/por fecha de factura/)).toBeInTheDocument()
    const dailyChart = screen.getAllByTestId("bar-chart").find((chart) => {
      const points = JSON.parse(chart.getAttribute("data-chart") || "[]")
      return points[0]?.accountingExpenses === 400
    })!
    const series = within(dailyChart).getAllByTestId("bar-series")
    expect(series.map((bar) => bar.getAttribute("data-key"))).toEqual(["revenue", "operatingExpenses", "accountingExpenses"])
    expect(series[1]).toHaveAttribute("data-stack", "expenses")
    expect(series[2]).toHaveAttribute("data-stack", "expenses")
    expect(series[0]).toHaveAttribute("data-stack", "revenue")
    fireEvent.click(screen.getByText("Exportar Gastos"))
    expect(downloadCSV).toHaveBeenLastCalledWith(
      [{ origen: "Gestoría", factura: "JUL-01", importe: 400 }],
      expect.any(String),
    )
  })

  it("keeps historical response aliases usable without the new breakdown", async () => {
    server.use(http.get("/api/dashboard", () => HttpResponse.json({
      resumen: { totalTurnos: 2, totalIngresos: 100, totalGastos: 25, beneficioNeto: 75 },
      dailyData: [{ dia: "01 jul", ingresos: 100, gastos: 25, mañana: 100, tarde: 0 }],
      turnoData: [{ name: "Mañana", value: 100 }],
      expenseData: [{ proveedor: "Anterior", total: 25 }], exportData: [], exportExpenses: [],
    })))
    render(<Dashboard />)
    expect(await screen.findByText("75.00 €")).toBeInTheDocument()
    expect(screen.getByText("Anterior")).toBeInTheDocument()
    const daily = JSON.parse(screen.getAllByTestId("bar-chart")[0].getAttribute("data-chart")!)
    expect(daily[0]).toMatchObject({ operatingExpenses: 25, accountingExpenses: 0 })
  })

  it("does not display or export the previous month when the next month fails", async () => {
    render(<Dashboard />)
    expect(await screen.findByText("5000.00 €")).toBeInTheDocument()
    server.use(http.get("/api/dashboard", () => HttpResponse.json({ error: "Fallo" }, { status: 500 })))
    const nextMonth = String(new Date().getMonth() === 0 ? 2 : 1)
    fireEvent.change(screen.getByRole("combobox", { name: "Mes del dashboard" }), { target: { value: nextMonth } })
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo cargar el resumen del mes")
    expect(screen.queryByText("5000.00 €")).not.toBeInTheDocument()
    expect(screen.queryByText("Turnos")).not.toBeInTheDocument()
    expect(screen.getByText("Exportar Turnos")).toBeDisabled()
    expect(screen.getByText("Exportar Gastos")).toBeDisabled()
    // Los filtros permanecen disponibles para recuperarse sin recargar la página.
    server.use(http.get("/api/dashboard", () => HttpResponse.json(mockDashboardData)))
    fireEvent.change(screen.getByRole("combobox", { name: "Mes del dashboard" }), { target: { value: String(new Date().getMonth() + 1) } })
    expect(await screen.findByText("5000.00 €")).toBeInTheDocument()
  })

  it("ignores a slow response for a month that is no longer selected", async () => {
    let releaseSlow!: () => void
    const slowGate = new Promise<void>((resolve) => { releaseSlow = resolve })
    const firstMonth = new Date().getMonth() + 1
    const slowMonth = firstMonth % 12 + 1
    const finalMonth = slowMonth % 12 + 1
    let slowStarted = false
    server.use(http.get("/api/dashboard", async ({ request }) => {
      const month = Number(new URL(request.url).searchParams.get("month"))
      if (month === slowMonth) {
        slowStarted = true
        await slowGate
      }
      return HttpResponse.json({
        ...mockDashboardData,
        summary: { ...mockDashboardData.summary, totalRevenue: month === finalMonth ? 7000 : 5000 },
      })
    }))
    render(<Dashboard />)
    await screen.findByText("5000.00 €")
    fireEvent.change(screen.getByRole("combobox", { name: "Mes del dashboard" }), { target: { value: String(slowMonth) } })
    await waitFor(() => expect(slowStarted).toBe(true))
    fireEvent.change(screen.getByRole("combobox", { name: "Mes del dashboard" }), { target: { value: String(finalMonth) } })
    await screen.findByText("7000.00 €")
    await act(async () => { releaseSlow(); await slowGate })
    expect(screen.getByText("7000.00 €")).toBeInTheDocument()
    expect(screen.queryByText("5000.00 €")).not.toBeInTheDocument()
  })
})
