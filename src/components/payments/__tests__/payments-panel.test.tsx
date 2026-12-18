import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import PaymentsPanel from "../payments-panel"

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "admin-1", role: "ADMIN" } } }),
}))

const config = {
  accounts: [
    { id: "bank", description: "Banco del obrador", entity: "BAKERY", theoreticalBalance: "500" },
    { id: "cash", description: "Caja del obrador", entity: "BAKERY", theoreticalBalance: "75" },
    { id: "cafe", description: "Caja de cafetería", entity: "COFFEE_SHOP", theoreticalBalance: "10" },
  ],
  paymentMethods: [
    { id: "bank-method", type: "BANK_TRANSFER" }, { id: "cash-method", type: "EFECTIVO", transactionLimit: "100" },
    { id: "card-method", type: "CARD" }, { id: "check-method", type: "CHECK" },
    { id: "mobile-method", type: "MOBILE_PAYMENT" }, { id: "debit-method", type: "DIRECT_DEBIT" },
  ],
}
const creditor = { id: "supplier", name: "Molino Norte" }
const invoice = {
  id: "invoice-1", number: "A/42", entity: "BAKERY", creditorId: creditor.id, creditor,
  confirmedAmount: "100", applications: [{ appliedAmount: "30" }],
}
const expense = {
  id: "expense-1", entity: "BAKERY", creditorId: creditor.id, creditor,
  status: "AUTORIZADO", amount: "20", concept: "Reparación", applications: [],
}
const dashboard = { invoices: [invoice], expenses: [expense], pendingExpenses: [], payments: [], cashAccounts: [], methods: [] }

afterEach(() => vi.unstubAllGlobals())

it("excludes paid documents and expenses without authorization, applies a partial payment and refreshes the list", async () => {
  const user = userEvent.setup()
  const fetchPayments = vi.fn()
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({
      ...dashboard,
      invoices: [
        invoice,
        { ...invoice, id: "paid", number: "A/43", confirmedAmount: "30" },
        { ...invoice, id: "without-creditor", number: "A/44", creditorId: null, creditor: null },
      ],
      expenses: [expense, { ...expense, id: "draft", status: "DRAFT", concept: "Sin autorizar" }],
    }))
    .mockResolvedValueOnce(Response.json({ number: 17 }, { status: 201 }))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, invoices: [{ ...invoice, applications: [{ appliedAmount: 55 }] }] }))
  vi.stubGlobal("fetch", fetchPayments)
  render(<PaymentsPanel />)

  const invoiceRow = await screen.findByRole("row", { name: /Factura A\/42.*70.00 €/ })
  expect(screen.getByRole("row", { name: /Reparación.*20.00 €/ })).toBeInTheDocument()
  expect(screen.queryByRole("row", { name: /A\/43|A\/44|Sin autorizar/ })).not.toBeInTheDocument()
  await user.click(within(invoiceRow).getByRole("button", { name: "Pagar" }))
  const appliedAmount = screen.getByRole("spinbutton", { name: "Aplicar" })
  expect(appliedAmount).toHaveValue(70)
  expect(appliedAmount).toHaveAttribute("max", "70")
  expect(screen.queryByRole("option", { name: /Caja de cafetería/ })).not.toBeInTheDocument()
  expect(screen.getByRole("option", { name: "Cheque" })).toBeInTheDocument()
  expect(screen.getByRole("option", { name: "Pago móvil" })).toBeInTheDocument()
  expect(screen.getByRole("option", { name: "Tarjeta" })).toBeInTheDocument()

  await user.selectOptions(screen.getByLabelText("Cuenta de origen"), "cash")
  await user.selectOptions(screen.getByLabelText("Medio"), "cash-method")
  expect(screen.getByLabelText("Medio")).toHaveValue("cash-method")
  expect(screen.getByRole("option", { name: "Efectivo · máx. 100.00 €" })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-10-04" } })
  fireEvent.change(appliedAmount, { target: { value: "25" } })
  await user.click(screen.getByRole("button", { name: "Confirmar salida" }))

  expect(await screen.findByRole("status")).toHaveTextContent("Pago Obrador-17 registrado correctamente")
  expect(fetchPayments).toHaveBeenNthCalledWith(3, "/api/pagos", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({
      entity: "BAKERY", paymentDate: "2026-10-04", paymentMethodId: "cash-method", fundsAccountId: "cash",
      creditorId: creditor.id, applications: [{ destinationType: "INVOICE", destinationId: invoice.id, appliedAmount: 25 }],
    }),
  }))
  expect(await screen.findByRole("row", { name: /Factura A\/42.*45.00 €/ })).toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Registrar pago" })).not.toBeInTheDocument()
})

it.each([
  { action: "Autorizar", approve: true, message: "Gasto autorizado" },
  { action: "Rechazar", approve: false, message: "Gasto rechazado" },
])("$action a pending expense using the version that was reviewed", async ({ action, approve, message }) => {
  const user = userEvent.setup()
  const pendingExpense = {
    ...expense, entity: "COFFEE_SHOP", category: { name: "Mantenimiento" },
    requester: { name: null, email: "turno@example.test" }, updatedAt: "2026-10-04T10:00:00Z",
  }
  const fetchPayments = vi.fn()
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, invoices: [], expenses: [], pendingExpenses: [pendingExpense] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, invoices: [], expenses: approve ? [expense] : [] }))
  vi.stubGlobal("fetch", fetchPayments)
  render(<PaymentsPanel />)

  await user.click(await screen.findByRole("button", { name: action }))
  expect(await screen.findByRole("status")).toHaveTextContent(message)
  expect(fetchPayments).toHaveBeenNthCalledWith(3, "/api/pagos/gastos/expense-1/autorizar", expect.objectContaining({
    method: "PATCH",
    body: JSON.stringify({
      authorizerId: "admin-1", updatedAt: pendingExpense.updatedAt, approve,
      rejectionReason: approve ? undefined : "Revisar justificante y concepto",
    }),
  }))
  expect(screen.queryByRole("button", { name: action })).not.toBeInTheDocument()
})

it("refreshes stale approvals and shows why the old version could not be approved", async () => {
  const user = userEvent.setup()
  const fetchPayments = vi.fn()
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, expenses: [], pendingExpenses: [expense] }))
    .mockResolvedValueOnce(Response.json({ code: "EXPENSE_CHANGED", error: "El gasto cambió" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, expenses: [], pendingExpenses: [{ ...expense, concept: "Reparación revisada" }] }))
  vi.stubGlobal("fetch", fetchPayments)
  render(<PaymentsPanel />)

  await user.click(await screen.findByRole("button", { name: "Autorizar" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("El gasto cambió")
  expect(screen.getByText("Reparación revisada")).toBeInTheDocument()
})

it("reloads both endpoints when changing entity and keeps the selected expense on a payment error", async () => {
  const user = userEvent.setup()
  const cafeExpense = { ...expense, entity: "COFFEE_SHOP", concept: null, creditor: null }
  const fetchPayments = vi.fn()
    .mockResolvedValueOnce(Response.json({ accounts: [], paymentMethods: [] }))
    .mockResolvedValueOnce(Response.json({ ...dashboard, invoices: [], expenses: [] }))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...dashboard, invoices: [], expenses: [cafeExpense] }))
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
  vi.stubGlobal("fetch", fetchPayments)
  render(<PaymentsPanel />)
  expect(await screen.findByText("Configuración pendiente.")).toBeInTheDocument()
  expect(screen.getByText("No hay documentos pendientes de pago.")).toBeInTheDocument()

  await user.selectOptions(screen.getByLabelText("Entidad"), "COFFEE_SHOP")
  const row = await screen.findByRole("row", { name: /Gasto expense-1.*Sin acreedor/ })
  expect(fetchPayments).toHaveBeenNthCalledWith(3, "/api/pagos/configuracion?entity=COFFEE_SHOP")
  expect(fetchPayments).toHaveBeenNthCalledWith(4, "/api/pagos?entity=COFFEE_SHOP")
  await user.click(within(row).getByRole("button", { name: "Pagar" }))
  await user.click(screen.getByRole("button", { name: "Confirmar salida" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo registrar el pago")
  expect(screen.getByRole("spinbutton", { name: "Aplicar" })).toHaveValue(20)
  await user.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("heading", { name: "Registrar pago" })).not.toBeInTheDocument()
})

it.each([
  [500, 200, "No se pudo cargar la configuración"],
  [200, 500, "No se pudo cargar pagos"],
])("shows the error from a failed load (%i / %i)", async (configStatus, dashboardStatus, message) => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: configStatus }))
    .mockResolvedValueOnce(Response.json({}, { status: dashboardStatus })))
  render(<PaymentsPanel />)
  expect(await screen.findByRole("alert")).toHaveTextContent(message)
})
