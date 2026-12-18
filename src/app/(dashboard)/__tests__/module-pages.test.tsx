import { fireEvent, render, screen, within } from "@testing-library/react"
import { useSession } from "next-auth/react"
import { afterEach, expect, it, vi } from "vitest"
import AdminInvoices from "../admin/facturas/page"
import AdminInventory from "../admin/inventario/page"
import AdminPayments from "../admin/pagos/page"
import Accounting from "../gestoria/page"
import ShiftTickets from "../gestoria/tickets/page"
import PartnerInvoices from "../socio/facturas/page"
import PartnerInventory from "../socio/inventario/page"
import PartnerPayments from "../socio/pagos/page"

vi.mock("next-auth/react", () => ({ useSession: vi.fn() }))
vi.mock("@/components/app-header", () => ({
  default: ({ subtitle }: { subtitle: string }) => <header>{subtitle}</header>,
}))

const pages = [
  { Page: AdminInvoices, role: "ADMIN", title: "Facturas", marker: "Facturas operativas" },
  { Page: PartnerInvoices, role: "PARTNER", title: "Facturas", marker: "Facturas operativas" },
  { Page: AdminInventory, role: "ADMIN", title: "Inventario", marker: "Harina" },
  { Page: PartnerInventory, role: "PARTNER", title: "Inventario", marker: "Harina" },
  { Page: AdminPayments, role: "ADMIN", title: "Pagos", marker: "Documentos pagables" },
  { Page: PartnerPayments, role: "PARTNER", title: "Pagos", marker: "Documentos pagables" },
  { Page: Accounting, role: "PARTNER", title: "Gestoría", marker: "Facturas capturadas" },
  { Page: ShiftTickets, role: "PARTNER", title: "Gestoría", marker: "Tickets de cierre por mes" },
] as const

const payloads: Record<string, unknown> = {
  "/api/inventario/facturas": { invoices: [], total: 0 },
  "/api/inventario/productos": { products: [{ id: "flour", code: "MP-001", posDescription: "Harina", status: "Activo", suppliers: [] }], total: 1 },
  "/api/inventario/proveedores": { suppliers: [], total: 0 },
  "/api/pagos/gastos": { expenses: [], page: 1, total: 0, pageSize: 20 },
  "/api/pagos/configuracion": { accounts: [], paymentMethods: [] },
  "/api/pagos": { invoices: [], expenses: [], pendingExpenses: [], payments: [] },
  "/api/gestoria/facturas": { invoices: [], total: 0 },
  "/api/gestoria/tickets": { tickets: [] },
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function setSession(role: string, name: string | null = "Ana") {
  vi.mocked(useSession).mockReturnValue({
    data: { user: { id: "user-1", role, name, email: "turno@example.test" }, expires: "2027-01-01" },
    status: "authenticated", update: vi.fn(),
  })
}

function mockRequests() {
  const fetchModules = vi.fn(async (input: string) => {
    const { pathname } = new URL(input, "http://localhost")
    if (!(pathname in payloads)) throw new Error(`Llamada inesperada: ${input}`)
    return Response.json(payloads[pathname])
  })
  vi.stubGlobal("fetch", fetchModules)
  return fetchModules
}

it.each(pages)("defers $marker until the $role session is ready", ({ Page }) => {
  vi.mocked(useSession).mockReturnValue({ data: null, status: "loading", update: vi.fn() })
  const fetchModules = mockRequests()
  render(<Page />)
  expect(screen.getByText("Cargando...")).toBeInTheDocument()
  expect(screen.queryByRole("main")).not.toBeInTheDocument()
  expect(fetchModules).not.toHaveBeenCalled()
})

it.each(pages)("opens $marker from the $role entry point", async ({ Page, role, title, marker }) => {
  mockRequests()
  setSession(role)
  render(<Page />)
  expect(screen.getByRole("banner")).toHaveTextContent(`${title} — Ana`)
  expect(await within(screen.getByRole("main")).findByText(marker)).toBeInTheDocument()
})

it.each([AdminInventory, PartnerInventory])("passes the user's inventory deletion permission to the product actions", async (Page) => {
  mockRequests()
  setSession("PARTNER", "Otro socio")
  const page = render(<Page />)
  const toggle = await screen.findByRole("button", { name: "Acciones" })
  fireEvent.click(toggle)
  expect(await screen.findByRole("button", { name: "Editar" })).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument()
  setSession("PARTNER", " Yomi ")
  page.rerender(<Page />)
  expect(await screen.findByRole("button", { name: "Eliminar" })).toBeInTheDocument()
})

it.each([AdminInvoices, PartnerInvoices])("keeps the expense list out of the invoice page for roles without access", async (Page) => {
  const fetchModules = mockRequests()
  setSession("EMPLOYEE", null)
  render(<Page />)
  expect(screen.getByRole("banner")).toHaveTextContent("Facturas — turno@example.test")
  expect(await screen.findByText("No hay facturas.")).toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Seguimiento de gastos corrientes" })).not.toBeInTheDocument()
  expect(fetchModules.mock.calls.some(([url]) => url.startsWith("/api/pagos/gastos"))).toBe(false)
})
