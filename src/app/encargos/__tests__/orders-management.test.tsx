import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import type { Order } from "@/types/order"
import OrdersPage from "../orders-client"

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated", data: { user: { id: "partner-1", role: "PARTNER" } } }),
}))
vi.mock("@/components/app-header", () => ({
  default: ({ subtitle }: { subtitle: string }) => <header>{subtitle}</header>,
}))

afterEach(() => vi.unstubAllGlobals())

function localNoon(days: number) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

function order(fields: Partial<Order>): Order {
  return {
    id: "order-1",
    clientName: "Zoe",
    clientPhone: "600000001",
    deliveryDate: localNoon(1),
    createdAt: localNoon(-2),
    deliveryLocation: "OBRADOR",
    comment: null,
    isPaid: false,
    isDelivered: false,
    ...fields,
  }
}

it("filters by name, phone and status and sorts upcoming orders independently of past orders", async () => {
  const user = userEvent.setup()
  const fetchOrders = vi.fn(async () => Response.json([
    order({ isPaid: true }),
    order({ id: "order-2", clientName: "Clara", clientPhone: "600000002", deliveryDate: localNoon(2), createdAt: localNoon(-3), isDelivered: true }),
    order({ id: "past", clientName: "Ana", clientPhone: "600000003", deliveryDate: localNoon(-1), createdAt: localNoon(-4) }),
  ]))
  vi.stubGlobal("fetch", fetchOrders)
  render(<OrdersPage />)

  const table = within(await screen.findByRole("table"))
  expect(fetchOrders).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/encargos\?month=\d+&year=\d{4}$/))
  const names = () => table.getAllByRole("cell", { name: /^(Clara|Zoe)$/ }).map((cell) => cell.textContent)
  expect(names()).toEqual(["Zoe", "Clara"])
  await user.click(table.getByRole("columnheader", { name: "Cliente" }))
  expect(names()).toEqual(["Clara", "Zoe"])
  await user.click(table.getByRole("columnheader", { name: "Cliente" }))
  expect(names()).toEqual(["Zoe", "Clara"])
  await user.click(table.getByRole("columnheader", { name: "Cliente" }))
  expect(names()).toEqual(["Clara", "Zoe"])
  await user.click(table.getByRole("columnheader", { name: "Teléfono" }))
  expect(names()).toEqual(["Zoe", "Clara"])
  await user.click(table.getByRole("columnheader", { name: "Creado" }))
  expect(names()).toEqual(["Clara", "Zoe"])

  const upcoming = within(screen.getByRole("heading", { name: "Encargos" }).closest("section")!)
  const search = upcoming.getByPlaceholderText("Buscar por nombre o teléfono...")
  fireEvent.change(search, { target: { value: "cLaRa" } })
  expect(names()).toEqual(["Clara"])
  fireEvent.change(search, { target: { value: "600000001" } })
  expect(names()).toEqual(["Zoe"])
  await user.click(upcoming.getByRole("button", { name: "Entregados" }))
  expect(upcoming.getByText("No se encontraron encargos con los filtros aplicados.")).toBeInTheDocument()
  await user.click(upcoming.getByRole("button", { name: "Limpiar" }))
  await user.click(upcoming.getByRole("button", { name: "Pagados" }))
  expect(within(upcoming.getByRole("table")).getByRole("cell", { name: "Zoe" })).toBeInTheDocument()
  expect(within(upcoming.getByRole("table")).queryByRole("cell", { name: "Clara" })).not.toBeInTheDocument()

  const expand = screen.getByRole("button", { name: "Encargos pasados (1)" })
  const past = within(expand.closest("section")!)
  expect(past.queryByRole("table")).not.toBeInTheDocument()
  await user.click(expand)
  expect(past.getByRole("cell", { name: "Ana" })).toBeInTheDocument()
  await user.click(past.getByRole("button", { name: "Entregados" }))
  expect(past.getByText("No se encontraron encargos con los filtros aplicados.")).toBeInTheDocument()
  expect(upcoming.getByRole("button", { name: "Pagados" })).toHaveAttribute("aria-pressed", "true")
})

it("keeps edits on a rejected order update and refreshes the list after retrying", async () => {
  const user = userEvent.setup()
  const original = order({})
  let saved = original
  const update = vi.fn()
    .mockReturnValueOnce(Response.json({ error: "El local no está disponible" }, { status: 409 }))
    .mockReturnValueOnce(Response.json({}))
  const fetchOrders = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/encargos/order-1" && init?.method === "PATCH") {
      const request = JSON.parse(String(init.body))
      const response = update(request)
      if (response.ok) saved = { ...saved, ...request }
      return response
    }
    return Response.json([saved])
  })
  vi.stubGlobal("fetch", fetchOrders)
  render(<OrdersPage />)

  const row = within(await screen.findByRole("row", { name: /Zoe/ }))
  await user.click(row.getByRole("button", { name: "Acciones" }))
  await user.click(row.getByRole("button", { name: "Editar" }))
  expect(screen.getByDisplayValue("600000001")).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText("Local de entrega"), "CAFETERIA")
  const save = screen.getByRole("button", { name: "Actualizar" })
  await user.click(save)
  expect(await screen.findByRole("alert")).toHaveTextContent("El local no está disponible")
  expect(screen.getByLabelText("Local de entrega")).toHaveValue("CAFETERIA")
  await user.click(save)
  expect(await screen.findByRole("status")).toHaveTextContent("Encargo actualizado")
  expect(screen.queryByRole("button", { name: "Actualizar" })).not.toBeInTheDocument()
  expect(within(screen.getByRole("row", { name: /Zoe/ })).getByText("Cafetería")).toBeInTheDocument()
  expect(update).toHaveBeenLastCalledWith({
    clientName: original.clientName, clientPhone: original.clientPhone, deliveryDate: expect.any(String), deliveryLocation: "CAFETERIA",
  })
})
