import { fireEvent, render, screen, waitFor } from "@testing-library/react"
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

  it.each([null, "shift-1"])("edits and refreshes the amount in tracking (shift: %s)", async (shiftId) => {
    const updatedAt = "2026-12-11T09:00:00.000Z"
    const expense = {
      id: "expense-1",
      shiftId,
      entity: "COFFEE_SHOP",
      concept: "PAN DE JAMON",
      accrualDate: "2026-12-01T00:00:00.000Z",
      categoryId: "cat-men",
      category: { code: "MEN", name: "Compras menores" },
      creditorId: null,
      creditor: null,
      amount: "46",
      receipt: "NO_RECEIPT",
      status: "PENDING_AUTHORIZATION",
      updatedAt,
      applications: [],
      requester: { name: "Yomi", email: "empleado@example.com" },
      shift: shiftId ? { date: "2026-12-11T12:00:00.000Z", shift: "mañana" } : null,
    }
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/pagos/configuracion")) return Response.json({ categories: [], creditors: [] })
      if (init?.method === "PATCH") {
        Object.assign(expense, JSON.parse(String(init.body)))
        return Response.json(expense)
      }
      return Response.json({ page: 1, total: 1, pageSize: 20, expenses: [expense] })
    })
    vi.stubGlobal("fetch", fetchMock)
    render(<CurrentExpensesTracking canAccess />)

    fireEvent.click(await screen.findByRole("button", { name: "Editar gasto: PAN DE JAMON" }))
    expect(screen.getByLabelText("Fecha")).toHaveValue("2026-12-01")
    expect(screen.getByLabelText("Importe")).toHaveValue(46)
    expect(screen.getByLabelText("Categoría")).toHaveValue("cat-men")
    fireEvent.change(screen.getByLabelText("Importe"), { target: { value: "36" } })
    const save = screen.getByRole("button", { name: "Guardar cambios" })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)

    await screen.findByText("36.00 €")
    expect(fetchMock).toHaveBeenCalledWith("/api/pagos/gastos/expense-1", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ amount: 36, updatedAt }),
    }))
  })
})
