import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useSession } from "next-auth/react"
import { afterEach, expect, it, vi } from "vitest"
import type { Shift, ShiftClose } from "@/types/shift"
import EmployeePage from "../page"

vi.mock("next-auth/react", () => ({ useSession: vi.fn(), signOut: vi.fn() }))
vi.mock("@/components/app-header", () => ({
  default: ({ subtitle }: { subtitle: string }) => <header>{subtitle}</header>,
}))

const shift: Shift = {
  id: "shift-1", date: "2026-10-04", shift: "mañana", status: "ABIERTO", cash: 20,
  caixaBankAmount: 10, santanderAmount: 0, cashExpense: 3, openingFund: 50, closingFund: 47,
  expenses: [{ id: "expense-1", supplier: "Proveedor", amount: 3 }],
  createdAt: "2026-10-04T08:00:00Z", createdBy: { name: null, email: "turno@example.test" },
}
const originalClose: ShiftClose = {
  id: "close-1", shiftId: shift.id, cashCloseNumber: "184",
  openingDateTime: "2026-10-04T08:00:00Z", closingDateTime: "2026-10-04T14:00:00Z",
  grossSales: 30, refunds: 0, discounts: 0, netSales: 30, cashSales: 20, cardSales: 10,
  breadVat4Base: 0, breadVat4Amount: 0, vat10Base: 27.27, vat10Amount: 2.73,
  varianceNote: null, confirmedAt: "2026-10-04T14:00:00Z",
}

function setSession(role = "EMPLOYEE", name: string | null = "Ana") {
  vi.mocked(useSession).mockReturnValue({
    data: { user: { id: "user-1", role, name, email: "turno@example.test" }, expires: "2027-01-01" },
    status: "authenticated", update: vi.fn(),
  })
}

function setupRequests(shifts: Shift[], mutate: (input: string, init: RequestInit) => Response) {
  const fetchShifts = vi.fn(async (input: string, init?: RequestInit) => {
    if (input === "/api/passkeys/list") return Response.json([])
    if (input === "/api/fund") return Response.json({ fund: 50 })
    if (input === "/api/shifts" && !init) return Response.json(shifts)
    if (init) return mutate(input, init)
    throw new Error(`Llamada inesperada: ${input}`)
  })
  vi.stubGlobal("fetch", fetchShifts)
  return fetchShifts
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it("opens a shift with the current fund, then blocks another opening after reloading", async () => {
  const user = userEvent.setup()
  const shifts: Shift[] = []
  setSession()
  const fetchShifts = setupRequests(shifts, () => {
    shifts.push({ ...shift, shift: "tarde" })
    return Response.json({}, { status: 201 })
  })
  render(<EmployeePage />)

  expect(screen.getByText("Cargando...")).toBeInTheDocument()
  expect(await screen.findByText("No tienes turnos registrados.")).toBeInTheDocument()
  expect(screen.getByDisplayValue("50.00")).toHaveAttribute("readonly")
  const today = new Date().toISOString().slice(0, 10)
  expect(screen.getByDisplayValue(today)).toHaveAttribute("readonly")
  await user.selectOptions(screen.getByRole("combobox"), "tarde")
  await user.click(screen.getByRole("button", { name: "Abrir Turno" }))

  expect(await screen.findByText("Turno abierto correctamente")).toBeInTheDocument()
  expect(fetchShifts).toHaveBeenCalledWith("/api/shifts", expect.objectContaining({
    method: "POST", body: JSON.stringify({ shift: "tarde", date: today }),
  }))
  expect(await screen.findByText(/Hay un turno abierto. Espera/)).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Abrir Turno" })).toBeDisabled()
  expect(screen.getByRole("heading", { name: "Face ID / Biometría" })).toBeInTheDocument()
})

it("does not display the opening form or passkey management for administrators", async () => {
  setSession("ADMIN")
  setupRequests([shift], () => { throw new Error("No se esperaban cambios") })
  render(<EmployeePage />)
  expect(await screen.findByRole("heading", { name: "Todos los Turnos" })).toBeInTheDocument()
  expect(screen.getByText("Hay un turno abierto.")).toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Abrir Turno" })).not.toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Face ID / Biometría" })).not.toBeInTheDocument()
})

it("saves the cash and card breakdown while calculating the fund from expenses", async () => {
  const user = userEvent.setup()
  setSession("EMPLOYEE", null)
  const shifts = [shift]
  const fetchShifts = setupRequests(shifts, (_input, { body }) => {
    shifts[0] = { ...shift, ...JSON.parse(String(body)) }
    return Response.json({})
  })
  render(<EmployeePage />)

  expect(await screen.findByText("Hola, turno@example.test")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Acciones del turno" }))
  await user.click(screen.getAllByRole("button", { name: "Editar" })[1])
  const [cash, caixa, santander] = screen.getAllByRole("spinbutton")
  fireEvent.change(cash, { target: { value: "30" } })
  fireEvent.change(caixa, { target: { value: "15.5" } })
  fireEvent.change(santander, { target: { value: "" } })
  await user.click(screen.getByRole("button", { name: "Acciones del turno" }))
  await user.click(screen.getAllByRole("button", { name: "Guardar" })[1])

  expect(await screen.findByText("Turno guardado correctamente")).toBeInTheDocument()
  expect(fetchShifts).toHaveBeenCalledWith("/api/shifts/shift-1", expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ cash: 30, caixaBankAmount: 15.5, santanderAmount: 0, closingFund: 47 }),
  }))
  expect(await screen.findByText("15.50")).toBeInTheDocument()
})

it("keeps the shift open after a failed close and can retry a reviewed close without a ticket", async () => {
  const user = userEvent.setup()
  const shifts = [shift]
  setSession()
  const mutate = vi.fn()
    .mockReturnValueOnce(Response.json({ error: "El turno cambió" }, { status: 409 }))
    .mockImplementationOnce(() => {
      shifts[0] = { ...shift, status: "CERRADO" }
      return Response.json({})
    })
  const fetchShifts = setupRequests(shifts, mutate)
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true))
  render(<EmployeePage />)
  await user.click(await screen.findByRole("button", { name: "Cerrar Turno" }))
  const close = screen.getByRole("button", { name: "Cerrar turno sin información" })
  expect(close).toBeDisabled()
  await user.click(screen.getByRole("checkbox", { name: "Producción revisada" }))
  await user.click(screen.getByRole("checkbox", { name: "Mermas revisadas" }))
  await user.click(close)
  expect(await screen.findAllByText("El turno cambió")).toHaveLength(2)
  expect(screen.getByRole("heading", { name: "Cierre de turno" })).toBeInTheDocument()
  await user.click(close)

  expect(await screen.findByText("Turno cerrado correctamente")).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Cierre de turno" })).not.toBeInTheDocument())
  expect(fetchShifts).toHaveBeenCalledWith("/api/shifts/shift-1", expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ status: "CERRADO", noInformation: true, operationalReview: { productionReviewed: true, wasteReviewed: true } }),
  }))
  expect(screen.getByRole("button", { name: "Abrir Turno" })).toBeEnabled()
})

it("reopens only the latest closed shift for partners and resubmits the corrected ticket", async () => {
  const user = userEvent.setup()
  setSession("PARTNER")
  const latest = { ...shift, status: "CERRADO", shiftClose: originalClose, operationalReview: {
    productionReviewed: true, wasteReviewed: true, confirmedAt: originalClose.confirmedAt,
  } }
  const shifts = [latest, { ...latest, id: "older", createdAt: "2026-10-03T08:00:00Z", shiftClose: null }]
  const fetchShifts = setupRequests(shifts, (_input, { body }) => {
    const change = JSON.parse(String(body))
    shifts[0] = { ...latest, status: change.status }
    return Response.json({})
  })
  render(<EmployeePage />)

  await user.click(await screen.findByRole("button", { name: "Reabrir" }))
  expect(await screen.findByText("Turno reabierto correctamente")).toBeInTheDocument()
  await user.click(await screen.findByRole("button", { name: "Cerrar Turno" }))
  expect(screen.getByLabelText(/^Número de cierre/)).toHaveValue("184")
  fireEvent.change(screen.getByLabelText(/^Efectivo del turno/), { target: { value: "22" } })
  expect(screen.getByRole("button", { name: "Confirmar y cerrar turno" })).toBeDisabled()
  fireEvent.change(screen.getByLabelText("Observación obligatoria"), { target: { value: "Se verificó el efectivo" } })
  await user.click(screen.getByRole("button", { name: "Confirmar y cerrar turno" }))

  expect(await screen.findByText("Turno cerrado correctamente")).toBeInTheDocument()
  const writes = fetchShifts.mock.calls.filter(([, init]) => init?.method === "PATCH")
  expect(writes.map(([input]) => input)).toEqual(["/api/shifts/shift-1", "/api/shifts/shift-1"])
  expect(JSON.parse(String(writes[0][1]?.body))).toEqual({ status: "ABIERTO" })
  expect(JSON.parse(String(writes[1][1]?.body))).toMatchObject({
    status: "CERRADO", close: { cashCloseNumber: "184", cash: "22", varianceNote: "Se verificó el efectivo" },
    operationalReview: { productionReviewed: true, wasteReviewed: true },
  })
})
