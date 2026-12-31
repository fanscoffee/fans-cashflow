import { describe, expect, it, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import FundPage from "../page"

vi.mock("next-auth/react", () => ({
  useSession: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}))

vi.mock("@/components/app-header", () => ({
  default: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div data-testid="app-header">
      <span>{title}</span>
      {subtitle && <span>{subtitle}</span>}
    </div>
  ),
}))

vi.mock("@/components/notification-bell", () => ({
  default: () => <div data-testid="notification-bell" />,
}))

import { useSession } from "next-auth/react"
import { usePathname } from "next/navigation"

const mockAdditions = [
  {
    id: "a1",
    amount: 100,
    description: "Test deposit",
    createdAt: "2026-07-20T10:00:00.000Z",
    createdBy: { name: "Admin", email: "admin@test.com" },
  },
]

function setupFetch(additions = mockAdditions, fund = 500) {
  const spy = vi.spyOn(global, "fetch")
  spy.mockImplementation((url: string | URL | Request) => {
    const u = typeof url === "string" ? url : ""
    if (u.includes("/api/fund-additions")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(additions) } as any)
    }
    if (u.includes("/api/fund")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ fund }) } as any)
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve(null) } as any)
  })
}

describe("FundPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useSession).mockReturnValue({
      data: { user: { role: "SOCIO" } },
      status: "authenticated",
      update: vi.fn(),
    } as any)
    vi.mocked(usePathname).mockReturnValue("/socio/fondo")
    setupFetch()
  })

  it("renders loading state initially", () => {
    vi.mocked(global.fetch).mockImplementation(() => new Promise(() => {}))
    render(<FundPage />)
    expect(screen.getByText("Cargando...")).toBeInTheDocument()
  })

  it("renders fund amount after loading", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getAllByText("500.00 €").length).toBeGreaterThan(0)
    })
  })

  it("filters additions by date from", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("Test deposit")).toBeInTheDocument()
    })

    const dateInputs = screen.getAllByDisplayValue("")
    fireEvent.change(dateInputs[0], { target: { value: "2026-07-21" } })

    await waitFor(() => {
      expect(screen.getByText("Test deposit")).toBeInTheDocument()
    })
  })

  it("filters additions by date to", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("Test deposit")).toBeInTheDocument()
    })

    const desdeLabel = screen.getAllByText("Hasta")[0]
    const dateInput = desdeLabel.closest("div")?.querySelector("input[type='date']") as HTMLInputElement
    fireEvent.change(dateInput, { target: { value: "2026-07-19" } })

    await waitFor(() => {
      expect(screen.getByText("No hay depósitos que coincidan con los filtros.")).toBeInTheDocument()
    })
  })

  it("shows pagination when more than 10 additions", async () => {
    const manyAdditions = Array.from({ length: 15 }, (_, i) => ({
      id: `a${i + 1}`,
      amount: 10 * (i + 1),
      description: `Deposit ${i + 1}`,
      createdAt: "2026-07-20T10:00:00.000Z",
      createdBy: { name: "Admin", email: "admin@test.com" },
    }))
    setupFetch(manyAdditions, 500)
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("Mostrando 10 de 15 depósitos")).toBeInTheDocument()
    })

    expect(screen.getByText(/Mostrar más/)).toBeInTheDocument()

    fireEvent.click(screen.getByText(/Mostrar más/))
    await waitFor(() => {
      expect(screen.getByText("Mostrando 15 de 15 depósitos")).toBeInTheDocument()
    })
  })

  it("resets page when filter changes", async () => {
    const manyAdditions = Array.from({ length: 15 }, (_, i) => ({
      id: `a${i + 1}`,
      amount: 10 * (i + 1),
      description: `Deposit ${i + 1}`,
      createdAt: "2026-07-20T10:00:00.000Z",
      createdBy: { name: "Admin", email: "admin@test.com" },
    }))
    setupFetch(manyAdditions, 500)
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("Mostrando 10 de 15 depósitos")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText(/Mostrar más/))
    await waitFor(() => {
      expect(screen.getByText("Mostrando 15 de 15 depósitos")).toBeInTheDocument()
    })

    fireEvent.input(screen.getByPlaceholderText("Descripción o persona..."), {
      target: { value: "Deposit 1" },
    })

    await waitFor(() => {
      expect(screen.getByText(/Mostrando/)).toBeInTheDocument()
    })
  })

  it("renders deposit form", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getAllByText("Depositar").length).toBeGreaterThan(0)
    })
  })

  it("refreshes the fund amount after depositing", async () => {
    let currentFund = 500
    vi.mocked(global.fetch).mockImplementation((url, init) => {
      const u = typeof url === "string" ? url : ""
      if (u.includes("/api/fund-additions")) {
        if (init?.method === "POST") {
          currentFund += 100
          return Promise.resolve({ ok: true, json: () => Promise.resolve({}) } as any)
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve(mockAdditions) } as any)
      }
      if (u.includes("/api/fund")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ fund: currentFund }) } as any)
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve(null) } as any)
    })

    render(<FundPage />)
    await waitFor(() => expect(screen.getAllByText("500.00 €").length).toBeGreaterThan(0))

    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "100" } })
    fireEvent.click(screen.getByRole("button", { name: "Depositar" }))

    await waitFor(() => {
      expect(screen.getAllByText("600.00 €").length).toBeGreaterThan(0)
    })
  })

  it("renders additions history", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getAllByText("Test deposit").length).toBeGreaterThan(0)
    })
  })

  it("filters additions by search text", async () => {
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("Test deposit")).toBeInTheDocument()
    })

    fireEvent.input(screen.getByPlaceholderText("Descripción o persona..."), {
      target: { value: "xyz" },
    })

    await waitFor(() => {
      expect(screen.getByText("No hay depósitos que coincidan con los filtros.")).toBeInTheDocument()
    })
  })

  it("shows empty state when no additions", async () => {
    setupFetch([], 0)
    render(<FundPage />)
    await waitFor(() => {
      expect(screen.getByText("No hay depósitos registrados.")).toBeInTheDocument()
    })
  })
  it("does not load or offer corrections to an employee or bakery account", () => {
    vi.mocked(useSession).mockReturnValue({ data: { user: { role: "EMPLOYEE" } }, status: "authenticated" } as any)
    render(<FundPage />)
    expect(screen.getByRole("alert")).toHaveTextContent("No tienes permiso")
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.queryByText("Corregir aportación")).not.toBeInTheDocument()
  })
  it("shows loading failures explicitly instead of claiming there are no deposits", async () => {
    vi.mocked(fetch).mockImplementation(async () => Response.json({ error: "Migración pendiente" }, { status: 503 }))
    render(<FundPage />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Migración pendiente")
    expect(screen.queryByText("No hay depósitos registrados.")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Actualizar fondo e historial" })).toBeInTheDocument()
  })
  it("corrects a deposit through review, reloads the effective amount, and shows its original and history", async () => {
    let corrected = false
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const path = String(url)
      if (init?.method === "PATCH") {
        corrected = true
        return Response.json({ previousAmount: 280, amount: 180, difference: -100, resultingFund: 400, revision: 1 })
      }
      if (path.includes("?amount=")) return Response.json({ additionId: "a1", previousAmount: 280, amount: 180, difference: -100, fund: 500, resultingFund: 400, revision: 0, openShift: null })
      if (path === "/api/fund") return Response.json({ fund: corrected ? 400 : 500 })
      return Response.json([{ ...mockAdditions[0], amount: corrected ? 180 : 280, originalAmount: 280, revision: corrected ? 1 : 0,
        corrections: corrected ? [{ id: "correction", previousAmount: 280, amount: 180, difference: -100,
          reason: "Importe mal introducido", createdBy: mockAdditions[0].createdBy, createdAt: "2026-12-31T12:00:00Z", appliedShiftId: null }] : [],
      }])
    })
    render(<FundPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Corregir aportación de 280.00 €" }))
    fireEvent.change(screen.getByLabelText("Importe correcto"), { target: { value: "180" } })
    fireEvent.change(screen.getByLabelText("Motivo de la corrección"), { target: { value: "Importe mal introducido" } })
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar corrección" }))
    await screen.findByRole("button", { name: "Corregir aportación de 180.00 €" })
    expect(screen.getByRole("status")).toHaveTextContent("Corrección registrada: 280.00 € → 180.00 €")
    expect(screen.getByText("Ver correcciones · original: 280.00 €")).toBeInTheDocument()
    expect(screen.getAllByText("400.00 €").length).toBeGreaterThan(0)
    expect(screen.queryByLabelText("Corregir aportación")).not.toBeInTheDocument()
    fireEvent.click(screen.getByText("Ver correcciones · original: 280.00 €"))
    expect(screen.getByText("Importe mal introducido")).toBeInTheDocument()
    expect(screen.getByText("Pendiente de incorporar en la siguiente apertura")).toBeInTheDocument()
  })
  it("does not offer to repeat a saved correction when only refreshing the history fails", async () => {
    let saved = false
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (init?.method === "PATCH") { saved = true; return Response.json({ previousAmount: 100, amount: 80, difference: -20, resultingFund: 480 }) }
      if (String(url).includes("?amount=")) return Response.json({ previousAmount: 100, amount: 80, difference: -20, fund: 500, resultingFund: 480, revision: 0, openShift: null })
      if (saved) throw new Error("refresh failed")
      return Response.json(String(url) === "/api/fund" ? { fund: 500 } : mockAdditions)
    })
    render(<FundPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Corregir aportación de 100.00 €" }))
    fireEvent.change(screen.getByLabelText("Importe correcto"), { target: { value: "80" } })
    fireEvent.change(screen.getByLabelText("Motivo de la corrección"), { target: { value: "Error de importe" } })
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar corrección" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("La corrección se ha guardado")
    expect(screen.getByRole("alert")).toHaveTextContent("no la repitas")
    expect(screen.queryByRole("button", { name: "Confirmar corrección" })).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1)
  })
})
