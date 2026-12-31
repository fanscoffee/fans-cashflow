import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("next-auth/react", () => ({ useSession: vi.fn() }))
vi.mock("@/components/app-header", () => ({ default: ({ subtitle }: { subtitle: string }) => <header>{subtitle}</header> }))
vi.mock("@/hooks/useAutoLogout", () => ({ useAutoLogout: vi.fn() }))
vi.mock("../employee-weekly-schedule", () => ({ default: ({ userId, manage }: { userId?: string; manage?: boolean }) =>
  <section aria-label="Calendario semanal de prueba" data-user-id={userId} data-manage={String(!!manage)}>Calendario semanal de prueba</section>,
}))
import { useSession } from "next-auth/react"
import EmployeeAreaPage from "../employee-area-page"
import EmployeeProfilePanel from "../employee-profile-panel"
import { vacationBalance, type EmployeeProfilePayload } from "@/lib/employee-profile"
import BakeryProfilePage from "@/app/(dashboard)/obrador/perfil/page"

const payload: EmployeeProfilePayload = {
  user: { id: "worker", name: "Empleado Uno", email: "worker@example.test" },
  profile: { id: "profile", startDate: "2026-01-01T00:00:00Z", updatedAt: "2026-12-01T12:00:00.000Z" },
  days: [{ id: "day", date: "2026-05-01T00:00:00Z", schedule: "08:00–16:00", worked: true, holiday: true, holidayName: "Fiesta local", notes: "", updatedAt: "2026-05-01T12:00:00.000Z" }],
  vacations: [{ id: "vacation", startsOn: "2026-01-01T00:00:00Z", endsOn: "2026-01-05T00:00:00Z", notes: "" }],
  payslips: [{ id: "slip", year: 2026, month: 12, fileName: "nomina.pdf", createdAt: "2026-12-20T12:00:00Z" }],
  balance: { carryover: 0, carryoverAnnual: 0, vacationEarned: 29.76, vacationAnnual: 30, holidayEarned: 1, earned: 30.76, annual: 31, taken: 5, reserved: 0, available: 25.76, annualRemaining: 26 },
  year: 2026, today: "2026-12-28",
}
beforeEach(() => {
  vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "worker", role: "EMPLOYEE" } } } as any)
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => Response.json(payload)))
})
afterEach(() => vi.unstubAllGlobals())

describe("employee profile UI", () => {
  it("lets a manager enable both scheduling teams with the current profile version, without changing role or other labor data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, teams: ["COFFEE_SHOP"] }))
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    expect(screen.getByRole("checkbox", { name: "Cafetería" })).toBeChecked()
    fireEvent.click(screen.getByRole("checkbox", { name: "Obrador" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar equipos" }))
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true))
    const write = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PATCH")!
    expect(write[0]).toBe("/api/empleados/worker")
    expect(JSON.parse(String(write[1]?.body))).toEqual({
      action: "TEAMS", teams: ["COFFEE_SHOP", "BAKERY"], expectedUpdatedAt: payload.profile!.updatedAt,
    })
  })
  it("disables saving an empty team selection and preserves selected teams on a conflict", async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) => init?.method === "PATCH"
      ? Response.json({ error: "Hay turnos publicados desde hoy" }, { status: 409 })
      : Response.json({ ...payload, teams: ["COFFEE_SHOP", "BAKERY"] }))
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.click(screen.getByRole("checkbox", { name: "Cafetería" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Obrador" }))
    expect(screen.getByRole("button", { name: "Guardar equipos" })).toBeDisabled()
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
    fireEvent.click(screen.getByRole("checkbox", { name: "Obrador" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar equipos" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Hay turnos publicados desde hoy")
    expect(screen.getByRole("checkbox", { name: "Obrador" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Cafetería" })).not.toBeChecked()
  })
  it("shows a shared worker's own memberships without offering membership edits", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, teams: ["COFFEE_SHOP", "BAKERY"] }))
    render(<EmployeeProfilePanel userId="worker" />)
    await screen.findByText("Equipos de planificación: Cafetería y Obrador")
    expect(screen.queryByRole("form", { name: "Equipos de planificación" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Guardar equipos" })).not.toBeInTheDocument()
  })
  it("does not offer team configuration before the real employment date is configured", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, profile: null, teams: ["COFFEE_SHOP"] }))
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByText("Pendiente de configurar")
    expect(screen.queryByRole("form", { name: "Equipos de planificación" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Guardar fecha de entrada" })).toBeInTheDocument()
  })
  it("provides the four read-only sections with a private payroll download", async () => {
    render(<EmployeeProfilePanel userId="worker" />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute("href", "/api/empleados/nominas/slip")
    fireEvent.click(screen.getByRole("button", { name: "Mi horario" }))
    expect(screen.getByLabelText("Calendario semanal de prueba")).toHaveAttribute("data-user-id", "worker")
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Días trabajados y festivos" }))
    expect(screen.getByText(/1 días registrados como trabajados · 1 festivos/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Vacaciones" }))
    expect(screen.getByRole("heading", { name: "Mis vacaciones" })).toBeInTheDocument()
    expect(screen.getByText(/no admite solicitudes/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Guardar|Publicar|Retirar|Anular|Registrar/ })).not.toBeInTheDocument()
  })
  it("does not display invented zero vacation balances for an unconfigured employee", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, profile: null, balance: null, days: [], vacations: [], payslips: [] }))
    render(<EmployeeProfilePanel userId="worker" />)
    expect(await screen.findByText("Pendiente de configurar")).toBeInTheDocument()
    expect(screen.queryByText("Generadas hasta hoy")).not.toBeInTheDocument()
  })
  it("hides payroll controls and files from a manager without HR permission while retaining the profile", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({
      ...payload, payslips: [], payrollAccess: { read: false, manage: false },
    }))
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByText("La consulta de nóminas está reservada a los responsables de RRHH autorizados.")
    expect(screen.queryByRole("link", { name: /Descargar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Publicar nómina" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Guardar fecha de entrada" })).toBeInTheDocument()
  })
  it("shows ordinary accrual and compensatory rest in the combined balance", async () => {
    render(<EmployeeProfilePanel userId="worker" />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    for (const [label, value] of [
      ["Vacaciones generadas", "29,76 días"],
      ["Descanso por festivos trabajados", "1 días"],
      ["Generadas hasta hoy", "30,76 días"],
      ["Disponibles devengadas (menos reservas)", "25,76 días"],
      ["Previsión de días del año", "31 días"],
    ]) {
      expect(screen.getByText(label).parentElement).toHaveTextContent(value)
    }
  })
  it("shows the prior-year carryover separately and includes it in the available balance", async () => {
    const next = { ...payload, year: 2027, today: "2027-01-31", balance: vacationBalance("2026-01-01", 2027, "2027-01-31", [{ startsOn: "2026-08-01", endsOn: "2026-08-20" }], [
      { date: "2026-01-02", worked: true, holiday: true }, { date: "2026-02-02", worked: true, holiday: true },
    ]) }
    vi.mocked(fetch).mockImplementation(async (url) => Response.json(String(url).includes("year=2027") ? next : payload))
    render(<EmployeeProfilePanel userId="worker" />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.change(screen.getByLabelText("Año del perfil"), { target: { value: "2027" } })
    await waitFor(() => expect(screen.getByText("Acumuladas de años anteriores").parentElement).toHaveTextContent("12 días"))
    expect(screen.getByText("Vacaciones generadas").parentElement).toHaveTextContent("2,5 días")
    expect(screen.getByText("Disponibles devengadas (menos reservas)").parentElement).toHaveTextContent("14,5 días")
    expect(screen.getByText(/Desde 2026, los días pendientes se acumulan/)).toBeInTheDocument()
  })
  it("labels future carryover estimates as forecasts rather than already accrued days", async () => {
    const next = { ...payload, year: 2027, today: "2026-06-30", balance: vacationBalance("2026-01-01", 2027, "2026-06-30", []) }
    vi.mocked(fetch).mockImplementation(async (url) => Response.json(String(url).includes("year=2027") ? next : payload))
    render(<EmployeeProfilePanel userId="worker" />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.change(screen.getByLabelText("Año del perfil"), { target: { value: "2027" } })
    await screen.findByText(/Previsión de acumuladas al comenzar 2027: 30 días/)
    expect(screen.getByText("Acumuladas de años anteriores").parentElement).toHaveTextContent("15 días")
  })
  it("reloads the holiday compensation after saving actual attendance", async () => {
    const initial = {
      ...payload, days: [{ ...payload.days[0], worked: false }],
      balance: { ...payload.balance!, holidayEarned: 0, earned: 29.76, annual: 30, available: 24.76, annualRemaining: 25 },
    }
    let saved = false
    const fetchProfile = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") { saved = true; return Response.json({ id: "day" }) }
      return Response.json(saved ? payload : initial)
    })
    vi.stubGlobal("fetch", fetchProfile)
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    expect(screen.getByText("Descanso por festivos trabajados").parentElement).toHaveTextContent("0 días")
    fireEvent.click(screen.getByRole("button", { name: "Días trabajados y festivos" }))
    fireEvent.click(screen.getByRole("button", { name: /Editar jornada/ }))
    expect(screen.getByLabelText("Día festivo")).toBeChecked()
    fireEvent.click(screen.getByLabelText("Día realmente trabajado"))
    fireEvent.click(screen.getByRole("button", { name: "Guardar jornada" }))
    await waitFor(() => expect(screen.getByText("Descanso por festivos trabajados").parentElement).toHaveTextContent("1 días"))
    expect(screen.getByText("Generadas hasta hoy").parentElement).toHaveTextContent("30,76 días")
    const patch = fetchProfile.mock.calls.find(([, init]) => init?.method === "PATCH")
    expect(JSON.parse(String(patch?.[1]?.body))).toMatchObject({
      action: "DAY", date: "2026-05-01", worked: true, holiday: true, expectedUpdatedAt: payload.days[0].updatedAt,
    })
    expect(within(screen.getByRole("table")).getByText("Sí")).toBeInTheDocument()
  })
  it("preserves form values and reports a failed management write", async () => {
    const fetchProfile = vi.fn(async (_url: string, init?: RequestInit) => init?.method
      ? Response.json({ error: "El registro ha cambiado" }, { status: 409 })
      : Response.json(payload))
    vi.stubGlobal("fetch", fetchProfile)
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.change(screen.getByLabelText("Fecha de entrada"), { target: { value: "2026-02-01" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar fecha de entrada" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("El registro ha cambiado")
    expect(screen.getByLabelText("Fecha de entrada")).toHaveValue("2026-02-01")
    expect(JSON.parse(String(fetchProfile.mock.calls[1][1]?.body))).toEqual({
      action: "PROFILE", startDate: "2026-02-01", expectedUpdatedAt: payload.profile!.updatedAt,
    })
  })
  it("loads the existing workday before editing instead of replacing its schedule with blank fields", async () => {
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.click(screen.getByRole("button", { name: "Días trabajados y festivos" }))
    fireEvent.click(screen.getByRole("button", { name: /Editar jornada/ }))
    expect(screen.getByLabelText("Horario previsto")).toHaveValue("08:00–16:00")
    expect(screen.getByLabelText("Día realmente trabajado")).toBeChecked()
    expect(screen.getByLabelText("Nombre del festivo")).toHaveValue("Fiesta local")
  })
  it("explains an unconfirmed holiday and confirms it in one action without clearing existing data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, days: [{ ...payload.days[0], worked: false }] }))
    vi.spyOn(window, "confirm").mockReturnValueOnce(true)
    render(<EmployeeProfilePanel userId="worker" manage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.click(screen.getByRole("button", { name: "Días trabajados y festivos" }))
    fireEvent.click(screen.getByRole("button", { name: /Editar jornada/ }))
    expect(screen.getByText(/Este festivo no sumará descanso/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Confirmar festivo trabajado/ }))
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true))
    const patch = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PATCH")
    expect(JSON.parse(String(patch?.[1]?.body))).toMatchObject({
      action: "DAY", worked: true, holiday: true, schedule: payload.days[0].schedule,
      notes: payload.days[0].notes, expectedUpdatedAt: payload.days[0].updatedAt,
    })
    vi.mocked(window.confirm).mockRestore()
  })
  it("ignores an obsolete employee response after selection changes", async () => {
    let resolveOld!: (response: Response) => void
    const old = new Promise<Response>((resolve) => { resolveOld = resolve })
    const fetchProfile = vi.fn().mockReturnValueOnce(old).mockResolvedValueOnce(Response.json({ ...payload, user: { ...payload.user, id: "other", name: "Empleado Dos" } }))
    vi.stubGlobal("fetch", fetchProfile)
    const { rerender } = render(<EmployeeProfilePanel userId="worker" manage />)
    rerender(<EmployeeProfilePanel userId="other" manage />)
    await screen.findByRole("heading", { name: "Empleado Dos" })
    await act(async () => { resolveOld(Response.json(payload)) })
    expect(screen.queryByRole("heading", { name: "Empleado Uno" })).not.toBeInTheDocument()
    expect(fetchProfile.mock.calls[0][1].signal.aborted).toBe(true)
  })
  it("allows retry after a load error", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("Sin conexión")).mockResolvedValueOnce(Response.json(payload))
    render(<EmployeeProfilePanel userId="worker" />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión")
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await screen.findByRole("heading", { name: "Empleado Uno" })
  })
  it.each([false, true])("shows only the selected person's published calendar in Mi horario (manage=%s)", async (manage) => {
    render(<EmployeeProfilePanel userId="worker" manage={manage} />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    fireEvent.click(screen.getByRole("button", { name: "Mi horario" }))
    const calendar = screen.getByLabelText("Calendario semanal de prueba")
    expect(calendar).toHaveAttribute("data-user-id", "worker")
    expect(calendar).toHaveAttribute("data-manage", "false")
    expect(screen.queryByText("Registrar horario y jornada")).not.toBeInTheDocument()
    expect(screen.queryByText(/días registrados como trabajados/)).not.toBeInTheDocument()
    expect(screen.queryByText("08:00–16:00")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Días trabajados y festivos" }))
    expect(screen.getByText("08:00–16:00")).toBeInTheDocument()
    if (manage) expect(screen.getByRole("button", { name: "Guardar jornada" })).toBeInTheDocument()
  })
})

describe("employee and management pages", () => {
  it.each(["BAKERY", "OBRADOR"])("opens %s's complete private profile from the new bakery page without directory/management calls", async (role) => {
    vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "worker", role } } } as any)
    render(<BakeryProfilePage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute("href", "/api/empleados/nominas/slip")
    fireEvent.click(screen.getByRole("button", { name: "Mi horario" }))
    expect(screen.getByLabelText("Calendario semanal de prueba")).toHaveAttribute("data-user-id", "worker")
    fireEvent.click(screen.getByRole("button", { name: "Vacaciones" }))
    expect(screen.getByRole("heading", { name: "Mis vacaciones" })).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.every(([url]) => String(url).startsWith("/api/empleados/worker?year="))).toBe(true)
    expect(screen.queryByRole("button", { name: /Guardar|Publicar|Retirar|Anular|Registrar/ })).not.toBeInTheDocument()
  })
  it("uses the signed-in employee id and never loads the staff directory", async () => {
    render(<EmployeeAreaPage />)
    await screen.findByRole("heading", { name: "Empleado Uno" })
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/empleados\/worker\?year=/), expect.any(Object))
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/empleados")).toBe(false)
  })
  it.each(["ADMIN", "SOCIO"])("lets %s select a managed employee", async (role) => {
    vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "manager", role } } } as any)
    vi.mocked(fetch).mockImplementation(async (url) => Response.json(url === "/api/empleados" ? { employees: [payload.user] } : payload))
    render(<EmployeeAreaPage manage />)
    fireEvent.click(screen.getByRole("button", { name: "Perfiles y nóminas" }))
    expect(await screen.findByLabelText("Empleado")).toHaveValue("worker")
    await screen.findByRole("button", { name: "Guardar fecha de entrada" })
  })
  it.each(["EMPLOYEE", "BAKERY", "OBRADOR"])("denies %s the management screen without fetching private records", (role) => {
    vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "worker", role } } } as any)
    render(<EmployeeAreaPage manage />)
    expect(screen.getByRole("alert")).toHaveTextContent("No tienes acceso")
    expect(fetch).not.toHaveBeenCalled()
  })
  it("does not render a profile or selector when the active directory is empty", async () => {
    vi.mocked(useSession).mockReturnValue({ status: "authenticated", data: { user: { id: "manager", role: "ADMIN" } } } as any)
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ employees: [] }))
    render(<EmployeeAreaPage manage />)
    fireEvent.click(screen.getByRole("button", { name: "Perfiles y nóminas" }))
    await screen.findByText("No hay empleados activos.")
    expect(screen.queryByLabelText("Empleado")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Guardar fecha de entrada" })).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith("/api/empleados/worker"))).toBe(false)
  })
})
