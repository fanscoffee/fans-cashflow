import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import Providers from "@/app/providers"
import { ShiftCard } from "../shift-card"

vi.mock("next-auth/react", () => ({
  SessionProvider: ({ children }: { children: ReactNode }) => children,
}))

const shift = {
  id: "shift-1",
  date: "2026-09-07",
  shift: "mañana",
  status: "ABIERTO",
  cash: 0,
  caixaBankAmount: 0,
  santanderAmount: 0,
  cashExpense: 0,
  openingFund: 100,
  closingFund: 100,
  expenses: [],
  currentExpenses: [],
  createdAt: "2026-09-07T00:00:00.000Z",
}

describe("ShiftCard current expenses", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("sends the complete concept typed by the employee", async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ categories: [{ id: "cat-men", code: "MEN", name: "Compras menores" }], creditors: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "expense-1" }), { status: 201 }))

    render(
      <Providers>
        <ShiftCard
          shift={shift}
          userRole="EMPLEADO"
          onSave={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn().mockResolvedValue(true)}
          onReopen={vi.fn().mockResolvedValue(undefined)}
          closingShift={null}
          onRefresh={vi.fn().mockResolvedValue(undefined)}
        />
      </Providers>,
    )

    await user.click(screen.getAllByRole("button", { name: "+ Gasto corriente" })[0])
    const concept = await screen.findByLabelText("Concepto")
    await user.type(concept, "CREMOSITO")
    await user.type(screen.getByLabelText("Importe"), "20")

    expect(concept).toHaveValue("CREMOSITO")
    await user.click(screen.getByRole("button", { name: "Guardar gasto" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const request = fetchMock.mock.calls[1]?.[1] as RequestInit
    expect(JSON.parse(String(request.body))).toMatchObject({ concept: "CREMOSITO", amount: 20 })
  })

  it("does not offer reopening for a shift that is not the latest one", () => {
    render(
      <Providers>
        <ShiftCard
          shift={{ ...shift, status: "CERRADO" }}
          userRole="SOCIO"
          onSave={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn().mockResolvedValue(true)}
          onReopen={vi.fn().mockResolvedValue(undefined)}
          canReopen={false}
          closingShift={null}
          onRefresh={vi.fn().mockResolvedValue(undefined)}
        />
      </Providers>,
    )

    expect(screen.queryByRole("button", { name: "Reabrir" })).not.toBeInTheDocument()
  })
})

it("lets partners edit and delete a legacy expense from the shift", async () => {
  const user = userEvent.setup()
  const fetchExpenses = vi.fn(async () => Response.json({}))
  vi.stubGlobal("fetch", fetchExpenses)
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  const props = {
    shift: { ...shift, expenses: [{ id: "expense-1", supplier: "Caja menor", amount: 25 }] },
    onSave: vi.fn(), onClose: vi.fn(), onReopen: vi.fn(), closingShift: null, onRefresh,
  }
  try {
    const component = render(<ShiftCard {...props} userRole="EMPLOYEE" />)
    const row = screen.getByText("Caja menor").parentElement!
    expect(within(row).queryByRole("button", { name: "Editar" })).not.toBeInTheDocument()
    component.rerender(<ShiftCard {...props} userRole="PARTNER" />)
    await user.click(within(row).getByRole("button", { name: "Editar" }))
    await user.click(within(row).getByRole("button", { name: "Cancelar edición del gasto" }))
    expect(fetchExpenses).not.toHaveBeenCalled()
    await user.click(within(row).getByRole("button", { name: "Editar" }))
    fireEvent.change(within(row).getByRole("textbox"), { target: { value: "Material de turno" } })
    fireEvent.change(within(row).getByRole("spinbutton"), { target: { value: "19.5" } })
    await user.click(within(row).getByRole("button", { name: "OK" }))

    await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce())
    expect(fetchExpenses).toHaveBeenNthCalledWith(1, "/api/shifts/shift-1/expenses", expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ expenseId: "expense-1", supplier: "Material de turno", amount: 19.5 }),
    }))
    await user.click(within(row).getByRole("button", { name: "X" }))
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2))
    expect(fetchExpenses).toHaveBeenNthCalledWith(2, "/api/shifts/shift-1/expenses", expect.objectContaining({
      method: "DELETE", body: JSON.stringify({ expenseId: "expense-1" }),
    }))
  } finally { vi.unstubAllGlobals() }
})
