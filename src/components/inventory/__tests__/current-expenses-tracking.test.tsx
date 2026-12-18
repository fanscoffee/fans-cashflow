import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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

describe("CurrentExpensesTracking extra expenses", () => {
  const expensesUrl = "/api/pagos/gastos"
  const entry = {
    id: "expense-1", entity: "OBRADOR", shift: null, shiftId: null, concept: "Material",
    category: { code: "MEN", name: "Compras menores" }, amount: "20", receipt: "SIN_JUSTIFICANTE",
    accrualDate: "2026-10-04", requester: { name: null, email: "turno@example.test" }, applications: [],
  }
  const expensePage = (expenses: object[]) => ({ expenses, page: 1, total: expenses.length, pageSize: 20 })

  afterEach(() => vi.unstubAllGlobals())

  it("does not request expenses for users without access", () => {
    const fetchExpenses = vi.fn()
    vi.stubGlobal("fetch", fetchExpenses)
    const { container } = render(<CurrentExpensesTracking canAccess={false} />)
    expect(container).toBeEmptyDOMElement()
    expect(fetchExpenses).not.toHaveBeenCalled()
  })

  it("keeps the form after a failed registration and remembers the entity used for the next extra expense", async () => {
    const user = userEvent.setup()
    const save = vi.fn()
      .mockReturnValueOnce(Response.json({}, { status: 409 }))
      .mockReturnValueOnce(Response.json({ id: entry.id }, { status: 201 }))
    let rows: object[] = []
    const fetchExpenses = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        const response = save()
        if (response.ok) rows = [{ ...entry, concept: "Material de limpieza", status: "PENDING_AUTHORIZATION" }]
        return response
      }
      if (url.startsWith("/api/pagos/configuracion")) return Response.json({
        categories: [{ id: "category", code: "MEN", name: "Compras menores" }],
        creditors: [{ id: "shop", type: "MERCHANDISE_SUPPLIER", name: "Proveedor de mercancía" }],
      })
      return Response.json(expensePage(rows))
    })
    vi.stubGlobal("fetch", fetchExpenses)
    render(<CurrentExpensesTracking canAccess />)
    expect(await screen.findByText("No hay gastos corrientes que mostrar.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "+ Gasto extra" }))
    await user.selectOptions(screen.getByLabelText("Entidad"), "BAKERY")
    await screen.findByRole("option", { name: "MEN · Compras menores" })
    expect(screen.queryByRole("option", { name: "Proveedor de mercancía" })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Categoría"), "category")
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-10-04" } })
    fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "Material de limpieza" } })
    fireEvent.change(screen.getByLabelText("Importe"), { target: { value: "20" } })
    const submit = screen.getByRole("button", { name: "Guardar gasto extra" })
    await user.click(submit)
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo guardar el gasto")
    expect(screen.getByLabelText("Importe")).toHaveValue(20)
    await user.click(submit)

    expect(await screen.findByText("Gasto extra registrado y enviado a autorización")).toBeInTheDocument()
    expect(await screen.findByRole("row", { name: /Obrador.*Material de limpieza.*20.00 €.*turno@example.test.*Sin turno.*Pendiente/ })).toBeInTheDocument()
    const [url, init] = fetchExpenses.mock.calls.find(([, request]) => request?.method === "POST")!
    expect(url).toBe(expensesUrl)
    expect(JSON.parse(String(init?.body))).toEqual({
      categoryId: "category", entity: "BAKERY", concept: "Material de limpieza", amount: 20, accrualDate: "2026-10-04", receipt: "NO_RECEIPT",
    })
    await user.click(screen.getByRole("button", { name: "+ Gasto extra" }))
    expect(screen.getByLabelText("Entidad")).toHaveValue("BAKERY")
    await user.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(screen.queryByRole("heading", { name: "Registrar gasto extra" })).not.toBeInTheDocument()
    await screen.findByRole("button", { name: "Editar gasto: Material de limpieza" })
  })

  it("displays legacy statuses and prevents edits for expenses with applications", async () => {
    const rows = [
      { ...entry, id: "draft", concept: "Compra borrador", status: "BORRADOR" },
      { ...entry, id: "rejected", concept: "Compra rechazada", status: "RECHAZADO" },
      { ...entry, id: "paid", concept: "Compra pagada", status: "PAGADO", receipt: "FACTURA" },
      { ...entry, id: "closed", concept: "Compra cerrada", status: "CERRADO" },
      { ...entry, id: "void", concept: "Compra anulada", status: "ANULADO" },
      { ...entry, id: "applied", concept: "Aplicación parcial", status: "AUTORIZADO", applications: [{ id: "application" }] },
    ]
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(expensePage(rows))))
    render(<CurrentExpensesTracking canAccess />)
    await screen.findByRole("row", { name: /Compra borrador.*Borrador/ })
    expect(screen.getByRole("row", { name: /Compra rechazada.*Rechazado/ })).toBeInTheDocument()
    expect(screen.getByRole("row", { name: /Compra pagada.*Factura.*Pagado/ })).toBeInTheDocument()
    expect(screen.getByRole("row", { name: /Compra cerrada.*Cerrado/ })).toBeInTheDocument()
    expect(screen.getByRole("row", { name: /Compra anulada.*Anulado/ })).toBeInTheDocument()
    expect(screen.getByRole("row", { name: /Aplicación parcial.*Autorizado/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Editar gasto: Compra borrador" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Editar gasto: Aplicación parcial" })).not.toBeInTheDocument()
  })

  it("preserves the row on cancellation or rejection and refreshes the list on successful deletion", async () => {
    const user = userEvent.setup()
    const fetchExpenses = vi.fn()
      .mockResolvedValueOnce(Response.json(expensePage([{ ...entry, status: "PENDING_AUTHORIZATION" }])))
      .mockResolvedValueOnce(Response.json({ error: "El gasto cambió" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json(expensePage([])))
    vi.stubGlobal("fetch", fetchExpenses)
    vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
    render(<CurrentExpensesTracking canAccess />)
    const row = await screen.findByRole("row", { name: /Material/ })
    const remove = within(row).getByRole("button", { name: "Eliminar" })
    await user.click(remove)
    expect(fetchExpenses).toHaveBeenCalledTimes(1)
    await user.click(remove)
    expect(await screen.findByText("El gasto cambió")).toBeInTheDocument()
    expect(row).toBeInTheDocument()
    await user.click(remove)
    expect(await screen.findByText("Gasto corriente eliminado correctamente")).toBeInTheDocument()
    expect(await screen.findByText("No hay gastos corrientes que mostrar.")).toBeInTheDocument()
    expect(fetchExpenses).toHaveBeenNthCalledWith(3, `${expensesUrl}/expense-1`, { method: "DELETE" })
  })

  it("recovers from a failed load and explains when the month filter has no matches", async () => {
    const user = userEvent.setup()
    const fetchExpenses = vi.fn()
      .mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockResolvedValueOnce(Response.json(expensePage([])))
      .mockResolvedValueOnce(Response.json(expensePage([])))
    vi.stubGlobal("fetch", fetchExpenses)
    render(<CurrentExpensesTracking canAccess />)

    expect(await screen.findByRole("alert")).toHaveTextContent("Error al cargar gastos corrientes")
    fireEvent.change(screen.getByLabelText("Mes del gasto"), { target: { value: "2026-10" } })
    expect(await screen.findByText("No hay gastos corrientes que coincidan con los filtros.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Quitar filtro de mes" }))
    expect(await screen.findByText("No hay gastos corrientes que mostrar.")).toBeInTheDocument()
  })
})
