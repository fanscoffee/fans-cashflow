import { describe, expect, it, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, within } from "@testing-library/react"
import AppHeader from "../app-header"

vi.mock("next-auth/react", () => ({
  useSession: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}))

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { src, alt, ...rest } = props
    return <img src={src as string} alt={alt as string} {...rest} />
  },
}))

vi.mock("@/components/notification-bell", () => ({
  default: () => <div data-testid="notification-bell" />,
}))

import { useSession, signOut } from "next-auth/react"
import { usePathname } from "next/navigation"

describe("AppHeader", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useSession).mockReturnValue({
      data: { user: { role: "ADMIN" } },
      status: "authenticated",
      update: vi.fn(),
    } as any)
    vi.mocked(usePathname).mockReturnValue("/socio")
  })

  it("renders title and subtitle", () => {
    render(<AppHeader title="Fans Cashflow" subtitle="My Subtitle" />)
    expect(screen.getByText("Fans Cashflow")).toBeInTheDocument()
    expect(screen.getByText("My Subtitle")).toBeInTheDocument()
  })

  it("keeps the full logo aspect ratio", () => {
    render(<AppHeader title="Fans Cashflow" />)
    const logo = screen.getByAltText("Fans")
    expect(logo).toHaveClass("object-contain")
    expect(logo).toHaveAttribute("width", "160")
    expect(logo).toHaveAttribute("height", "84")
    expect(logo).toHaveAttribute("loading", "eager")
  })

  it("renders grouped nav links for ADMIN role", () => {
    render(<AppHeader title="Fans Cashflow" />)
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Admin" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Operativa" }))
    expect(screen.getByRole("link", { name: "Fondo" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Historial de Turnos" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Efectivo" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Turno" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Gestión" }))
    expect(screen.getByRole("link", { name: "Inventario" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Facturas" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Gestoría" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Tickets de turnos" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Pagos" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Encargos" })).toBeInTheDocument()
  })

  it("renders limited nav links for EMPLOYEE role", () => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { role: "EMPLEADO" } },
      status: "authenticated",
      update: vi.fn(),
    } as any)
    render(<AppHeader title="Fans Cashflow" />)
    expect(screen.getByRole("link", { name: "Turno" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Recepciones" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Encargos" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument()
  })

  it("renders custom links when provided", () => {
    const customLinks = [
      { href: "/custom", label: "CustomLink" },
    ]
    render(<AppHeader title="Fans Cashflow" links={customLinks} />)
    expect(screen.getByRole("link", { name: "CustomLink" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument()
  })

  it("calls signOut when the exit control is clicked", () => {
    render(<AppHeader title="Fans Cashflow" />)
    fireEvent.click(screen.getByText("Salir"))
    expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/login" })
  })

  it("toggles mobile menu on hamburger click", () => {
    render(<AppHeader title="Fans Cashflow" />)
    const hamburger = screen.getByLabelText("Menú")
    fireEvent.click(hamburger)
    expect(screen.getByText("Cerrar sesión")).toBeInTheDocument()
  })

  it.each([
    ["ADMIN", "/admin/gastos"],
    ["PARTNER", "/socio/gastos"],
    ["SOCIO", "/socio/gastos"],
  ])("links %s to expense tracking on desktop and mobile", (role, href) => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { role } }, status: "authenticated", update: vi.fn(),
    } as any)
    vi.mocked(usePathname).mockReturnValue(href)
    render(<AppHeader title="Fans Cashflow" />)
    fireEvent.click(screen.getByRole("button", { name: "Gestión" }))
    const desktop = within(screen.getByRole("navigation", { name: "Navegación principal" }))
    expect(desktop.getByRole("link", { name: "Gastos corrientes" })).toHaveAttribute("href", href)
    expect(desktop.getByRole("link", { name: "Gastos corrientes" })).toHaveAttribute("aria-current", "page")
    expect(desktop.queryByRole("link", { name: "Pagos" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    const mobile = within(screen.getByRole("navigation", { name: "Navegación móvil" }))
    expect(mobile.getByRole("link", { name: "Gastos corrientes" })).toHaveAttribute("href", href)
    expect(mobile.queryByRole("link", { name: "Pagos" })).not.toBeInTheDocument()
  })

  it("does not restore retired payment links through custom navigation", () => {
    render(<AppHeader title="Fans Cashflow" links={[
      { href: "/admin/pagos", label: "Pagos" },
      { href: "/admin/gastos", label: "Gastos corrientes" },
    ]} />)
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(screen.queryByRole("link", { name: "Pagos" })).not.toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Gastos corrientes" })).toHaveLength(2)
  })

  it.each(["EMPLOYEE", "EMPLEADO", "BAKERY", "OBRADOR"])("does not offer expense management to %s", (role) => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { role } }, status: "authenticated", update: vi.fn(),
    } as any)
    render(<AppHeader title="Fans Cashflow" />)
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(screen.queryByRole("link", { name: "Gastos corrientes" })).not.toBeInTheDocument()
  })

  it.each(["EMPLOYEE", "EMPLEADO"])("offers a private Perfil entry on desktop and mobile for %s", (role) => {
    vi.mocked(useSession).mockReturnValue({ data: { user: { role } }, status: "authenticated", update: vi.fn() } as any)
    vi.mocked(usePathname).mockReturnValue("/empleado/perfil")
    render(<AppHeader title="Fans Cashflow" />)
    const desktop = within(screen.getByRole("navigation", { name: "Navegación principal" }))
    expect(desktop.getByRole("link", { name: "Perfil" })).toHaveAttribute("href", "/empleado/perfil")
    expect(desktop.getByRole("link", { name: "Perfil" })).toHaveAttribute("aria-current", "page")
    expect(desktop.getByRole("link", { name: "Turno" })).not.toHaveAttribute("aria-current")
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(within(screen.getByRole("navigation", { name: "Navegación móvil" })).getByRole("link", { name: "Perfil" })).toHaveAttribute("href", "/empleado/perfil")
    expect(screen.queryByRole("link", { name: "Equipo" })).not.toBeInTheDocument()
  })
  it.each([["ADMIN", "/admin/equipo"], ["PARTNER", "/socio/equipo"], ["SOCIO", "/socio/equipo"]])("offers employee management to %s", (role, href) => {
    vi.mocked(useSession).mockReturnValue({ data: { user: { role } }, status: "authenticated", update: vi.fn() } as any)
    render(<AppHeader title="Fans Cashflow" />)
    fireEvent.click(screen.getByRole("button", { name: "Gestión" }))
    expect(screen.getByRole("link", { name: "Equipo" })).toHaveAttribute("href", href)
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(within(screen.getByRole("navigation", { name: "Navegación móvil" })).getByRole("link", { name: "Equipo" })).toHaveAttribute("href", href)
  })
  it.each(["BAKERY", "OBRADOR"])("offers %s their personal profile without cash/team-management access", (role) => {
    vi.mocked(useSession).mockReturnValue({ data: { user: { role } }, status: "authenticated", update: vi.fn() } as any)
    vi.mocked(usePathname).mockReturnValue("/obrador/perfil")
    render(<AppHeader title="Fans Cashflow" />)
    const desktop = within(screen.getByRole("navigation", { name: "Navegación principal" }))
    expect(desktop.getByRole("link", { name: "Perfil" })).toHaveAttribute("href", "/obrador/perfil")
    expect(desktop.getByRole("link", { name: "Perfil" })).toHaveAttribute("aria-current", "page")
    expect(desktop.getByRole("link", { name: "Encargos" })).toHaveAttribute("href", "/encargos")
    expect(screen.queryByRole("link", { name: /Turno|Equipo|Recepciones/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(within(screen.getByRole("navigation", { name: "Navegación móvil" })).getByRole("link", { name: "Perfil" })).toHaveAttribute("href", "/obrador/perfil")
  })
})
