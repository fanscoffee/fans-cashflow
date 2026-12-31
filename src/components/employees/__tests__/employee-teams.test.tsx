import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("next-auth/react", () => ({ useSession: vi.fn() }))
vi.mock("@/components/app-header", () => ({ default: () => <header>Equipo</header> }))
vi.mock("@/hooks/useAutoLogout", () => ({ useAutoLogout: vi.fn() }))
import { useSession } from "next-auth/react"
import EmployeeAreaPage from "../employee-area-page"
import EmployeeWeeklySchedule from "../employee-weekly-schedule"
import { employeeToday } from "@/lib/employee-profile"
import { scheduleAddDays, scheduleMonday, type EmployeeSchedulePayload } from "@/lib/employee-schedule"

const week = scheduleMonday(employeeToday())
const coffee: EmployeeSchedulePayload = {
  team: "COFFEE_SHOP", startsOn: week, revision: 3, publishedAt: `${week}T12:00:00Z`, holidayDates: [week],
  employees: [{ id: "coffee-worker", name: "Persona Cafetería", startDate: "2020-01-01" }],
  blocks: [{ id: "coffee-block", userId: "coffee-worker", date: week, startsAt: 480, endsAt: 960 }], vacations: [],
}
const bakery: EmployeeSchedulePayload = {
  ...coffee, team: "BAKERY", revision: 7,
  employees: [{ id: "baker", name: "Persona Obrador", startDate: "2020-01-01" }],
  blocks: [{ ...coffee.blocks[0], id: "bakery-block", userId: "baker" }],
}

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "manager", role: "ADMIN" } } } as any)
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost")
    if (init?.method) return Response.json({ revision: 8, publishedAt: `${week}T12:00:00Z`, ok: true })
    if (url.pathname === "/api/empleados") return Response.json({ employees: url.searchParams.get("team") === "BAKERY"
      ? [{ id: "baker", name: "Persona Obrador", email: "baker@example.test" }]
      : [{ id: "coffee-worker", name: "Persona Cafetería", email: "coffee@example.test" }] })
    if (url.pathname === "/api/empleados/horarios") return Response.json(url.searchParams.get("team") === "BAKERY" ? bakery : coffee)
    const isBaker = url.pathname.includes("/baker")
    return Response.json({
      user: { id: isBaker ? "baker" : "coffee-worker", name: isBaker ? "Persona Obrador" : "Persona Cafetería", email: "person@example.test" },
      profile: null, days: [], vacations: [], payslips: [], balance: null, year: 2026, today: employeeToday(),
    })
  }))
  vi.spyOn(window, "confirm").mockReturnValue(true)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe("team scheduling composition", () => {
  it("separates staff and coverage, preserves both drafts on team switches, and publishes only the bakery revision", async () => {
    render(<EmployeeAreaPage manage />)
    await screen.findByText("Publicada · versión 3")
    expect(screen.getByRole("button", { name: "Cafetería" })).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–16:00/ }))
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    expect(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–17:00/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Obrador" }))
    await screen.findByText("Publicada · versión 7")
    expect(screen.queryByRole("button", { name: /Persona Cafetería,/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Persona Obrador,.*08:00–16:00/ })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Cuadrante semanal — Obrador" })).toBeInTheDocument()
    expect(within(screen.getByRole("region", { name: "Planificador semanal del equipo" })).getByText("06:30–21:30")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: /Persona Obrador,.*08:00–16:00/ }))
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "18:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    fireEvent.click(screen.getByRole("button", { name: "Cafetería" }))
    expect(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–17:00/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Obrador" }))
    expect(screen.getByRole("button", { name: /Persona Obrador,.*08:00–18:00/ })).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar semana" }))
    await screen.findByRole("status")
    const writes = vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method)
    expect(writes).toHaveLength(1)
    expect(JSON.parse(String(writes[0][1]?.body))).toEqual({
      team: "BAKERY", startsOn: week, expectedRevision: 7, holidayDates: [week],
      blocks: [{ userId: "baker", date: week, startsAt: 480, endsAt: 1080 }],
    })
    fireEvent.click(screen.getByRole("button", { name: "Cafetería" }))
    expect(screen.getByRole("button", { name: "Guardar y publicar semana" })).toBeEnabled()
    expect(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–17:00/ })).toBeInTheDocument()
  })

  it("loads the bakery directory and selected profile without mixing cafeteria staff", async () => {
    render(<EmployeeAreaPage manage />)
    await screen.findByText("Publicada · versión 3")
    fireEvent.click(screen.getByRole("button", { name: "Obrador" }))
    await screen.findByText("Publicada · versión 7")
    fireEvent.click(screen.getByRole("button", { name: "Perfiles y nóminas" }))
    await screen.findByRole("heading", { name: "Persona Obrador" })
    const selector = screen.getByRole("combobox", { name: "Empleado" })
    expect(selector).toHaveValue("baker")
    expect(screen.getByRole("option", { name: "Persona Obrador" })).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: "Persona Cafetería" })).not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith("/api/empleados?team=BAKERY", expect.any(Object))
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith("/api/empleados/baker?year="))).toBe(true)
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith("/api/empleados/coffee-worker?year="))).toBe(false)
    expect(screen.getByRole("button", { name: "Guardar fecha de entrada" })).toBeInTheDocument()
  })

  it("sends the bakery team on an explicit worked-holiday confirmation", async () => {
    render(<EmployeeWeeklySchedule manage team="BAKERY" />)
    await screen.findByText("Publicada · versión 7")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar festivo trabajado: Persona Obrador" }))
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "POST")).toBe(true))
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "POST")!
    expect(JSON.parse(String(call[1]?.body))).toEqual({ team: "BAKERY", startsOn: week, expectedRevision: 7, userId: "baker", date: week })
  })
})

describe("shared employees in the calendar", () => {
  const shared: EmployeeSchedulePayload = {
    ...coffee, employees: [{ ...coffee.employees[0], teams: ["COFFEE_SHOP", "BAKERY"] }],
    referenceBlocks: [{ id: "reference", team: "BAKERY", userId: "coffee-worker", date: week, startsAt: 1080, endsAt: 1200 }],
  }
  it("shows other-team shifts read-only without increasing this team's hours or coverage", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(shared))
    render(<EmployeeWeeklySchedule manage team="COFFEE_SHOP" />)
    await screen.findByText("Publicada · versión 3")
    expect(screen.getByRole("button", { name: "Persona Cafetería · Compartida" })).toBeInTheDocument()
    const reference = screen.getByRole("button", { name: /18:00–20:00 · Obrador · Solo consulta/ })
    expect(reference).toHaveAttribute("aria-disabled", "true")
    expect(reference.parentElement).toHaveAttribute("draggable", "false")
    fireEvent.click(reference)
    expect(screen.queryByRole("form")).not.toBeInTheDocument()
    expect(screen.getByTitle("16:00–21:30: Sin personal asignado")).toBeInTheDocument()
    expect(screen.getByLabelText("Resumen semanal por empleado")).toHaveTextContent("Persona Cafetería: 8 h previstas")
    expect(screen.getByLabelText("Horas previstas por equipo")).toHaveTextContent("Cafetería: 8 h · Obrador: 2 h · Total: 10 h")
  })
  it("blocks an edit that would overlap a published shift in the other team without writing", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(shared))
    render(<EmployeeWeeklySchedule manage team="COFFEE_SHOP" />)
    await screen.findByText("Publicada · versión 3")
    fireEvent.click(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–16:00/ }))
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "19:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    expect(screen.getByRole("alert")).toHaveTextContent("otro equipo")
    expect(screen.getByLabelText("Hora de salida")).toHaveValue("19:00")
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
  })
  it("publishes only editable blocks and never copies read-only references into the payload", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(shared))
    render(<EmployeeWeeklySchedule manage team="COFFEE_SHOP" />)
    await screen.findByText("Publicada · versión 3")
    fireEvent.click(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–16:00/ }))
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar semana" }))
    await screen.findByText(/Semana publicada/)
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")!
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      team: "COFFEE_SHOP", startsOn: week, expectedRevision: 3, holidayDates: [week],
      blocks: [{ userId: "coffee-worker", date: week, startsAt: 480, endsAt: 1020 }],
    })
  })
  it("combines a personal schedule from both teams, with labels and totals but no management actions", async () => {
    const own: EmployeeSchedulePayload = {
      ...shared, combined: true, team: undefined, referenceBlocks: [],
      blocks: [
        { ...coffee.blocks[0], team: "COFFEE_SHOP", holiday: true },
        { ...shared.referenceBlocks![0], date: scheduleAddDays(week, 1), holiday: false },
      ],
    }
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(own))
    render(<EmployeeWeeklySchedule userId="coffee-worker" />)
    await screen.findByText("Horario combinado publicado · Cafetería y Obrador")
    expect(screen.getByRole("button", { name: /08:00–16:00 · Cafetería/ })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("button", { name: /18:00–20:00 · Obrador/ })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByLabelText("Horas previstas por equipo")).toHaveTextContent("Cafetería: 8 h · Obrador: 2 h · Total: 10 h")
    expect(screen.getByLabelText("Resumen semanal por empleado")).toHaveTextContent("10 h previstas")
    expect(screen.queryByRole("button", { name: /Guardar|Añadir|Confirmar|Ajustar/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Actualizar mi horario" })).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(`/api/empleados/horarios?week=${week}&userId=coffee-worker`, expect.any(Object))
  })
  it("warns about a publication in the other calendar without discarding the local editor or silently reloading", async () => {
    render(<EmployeeWeeklySchedule manage team="COFFEE_SHOP" />)
    await screen.findByText("Publicada · versión 3")
    fireEvent.click(screen.getByRole("button", { name: /Persona Cafetería,.*08:00–16:00/ }))
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    fireEvent(window, new CustomEvent("employee-schedule-published", { detail: "BAKERY" }))
    expect(screen.getByRole("status")).toHaveTextContent("Se ha publicado otro calendario")
    expect(screen.getByLabelText("Hora de salida")).toHaveValue("17:00")
    expect(fetch).toHaveBeenCalledOnce()
  })
  it("uses the current holiday draft in management instead of the published block's stale flag", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...shared, blocks: [{ ...coffee.blocks[0], team: "COFFEE_SHOP", holiday: true }] }))
    render(<EmployeeWeeklySchedule manage team="COFFEE_SHOP" />)
    await screen.findByText("Publicada · versión 3")
    expect(screen.getByText("Festivo previsto")).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole("checkbox")[0])
    expect(screen.queryByText("Festivo previsto")).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole("checkbox")[0])
    expect(screen.getByText("Festivo previsto")).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
  })
  it("does not describe a single-team worker's personal schedule as shared", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({
      ...coffee, combined: true, team: undefined, employees: [{ ...coffee.employees[0], teams: ["COFFEE_SHOP"] }],
      blocks: [{ ...coffee.blocks[0], team: "COFFEE_SHOP" }],
    }))
    render(<EmployeeWeeklySchedule userId="coffee-worker" />)
    await screen.findByText("Publicada · versión 3")
    expect(screen.queryByText("Horario combinado publicado · Cafetería y Obrador")).not.toBeInTheDocument()
  })
})
