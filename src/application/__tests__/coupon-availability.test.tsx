import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import AppHeader from "@/components/app-header"
import NotificationBell from "@/components/notification-bell"
import CouponsPage from "@/app/cupones/page"

vi.mock("@/application/customer-capabilities", () => ({ isCouponCapabilityEnabled: () => false }))
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u", role: "ADMIN" } }, status: "authenticated" }),
  signOut: vi.fn(),
}))
vi.mock("next/navigation", () => ({ usePathname: () => "/socio" }))
vi.mock("next/image", () => ({ default: () => null }))

describe("coupon access hidden without disabling order notifications", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([])))
  })
  afterEach(() => vi.unstubAllGlobals())
  it("removes desktop and mobile links, including explicitly supplied links", async () => {
    const { rerender } = render(<AppHeader title="Prueba" />)
    await act(async () => { await Promise.resolve() })
    fireEvent.click(screen.getByRole("button", { name: "Gestión" }))
    expect(screen.queryByRole("link", { name: "Cupones" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Menú" }))
    expect(screen.queryByRole("link", { name: "Cupones" })).not.toBeInTheDocument()
    await act(async () => {
      rerender(<AppHeader title="Prueba" links={[{ href: "/cupones", label: "Acceso directo" }]} />)
    })
    expect(screen.queryByRole("link", { name: "Acceso directo" })).not.toBeInTheDocument()
  })
  it("does not request coupon notifications even when the caller passes true", async () => {
    await act(async () => { render(<NotificationBell canManageCoupons canSeeCouponNotifications />) })
    expect(fetch).toHaveBeenCalledWith("/api/encargos/upcoming")
    expect(fetch).not.toHaveBeenCalledWith("/api/cupones/pendientes")
  })
  it("guards the server page without rendering coupon tools", async () => {
    await act(async () => { render(<CouponsPage />) })
    expect(screen.getByText("El módulo de cupones no está disponible para este cliente.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Comprobar" })).not.toBeInTheDocument()
  })
})
