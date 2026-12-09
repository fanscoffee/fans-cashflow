import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import CurrentExpensesTracking from "../current-expenses-tracking"

describe("CurrentExpensesTracking", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("navigates between pages and resets to page one when the filters change", async () => {
    const fetchExpenses = vi.fn(async (input: string) => {
      const { searchParams } = new URL(input, "http://localhost")
      const page = Number(searchParams.get("page"))
      const month = searchParams.get("month")
      const search = searchParams.get("search")
      const concept = [search || "Gasto", month || "historial", page].join(" · ")
      return Response.json({
        page,
        pageSize: 20,
        total: search ? 1 : 21,
        expenses: [{
          id: concept,
          entity: "COFFEE_SHOP",
          concept,
          accrualDate: "2025-12-01T00:00:00.000Z",
          amount: 25,
          receipt: "NO_RECEIPT",
          status: "PENDING_AUTHORIZATION",
          category: { code: "MEN", name: "Compras menores" },
          requester: { name: "Ana", email: "ana@example.com" },
          shift: null,
        }],
      })
    })
    vi.stubGlobal("fetch", fetchExpenses)
    render(<CurrentExpensesTracking canAccess />)

    await screen.findByText("Gasto · historial · 1")
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Gasto · historial · 2")
    expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }))
    await screen.findByText("Gasto · historial · 1")

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Gasto · historial · 2")
    fireEvent.change(screen.getByLabelText("Mes del gasto"), { target: { value: "2025-12" } })
    await screen.findByText("Gasto · 2025-12 · 1")

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Gasto · 2025-12 · 2")
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar gastos" }), { target: { value: "Material" } })
    await screen.findByText("Material · 2025-12 · 1")
    expect(screen.queryByRole("navigation", { name: "Paginación de gastos" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro de mes" }))
    await screen.findByText("Material · historial · 1")
  })
})
