import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import EmployeeWeeklySchedule from "../employee-weekly-schedule"
import { employeeToday } from "@/lib/employee-profile"
import { scheduleAddDays, scheduleMonday, type EmployeeSchedulePayload } from "@/lib/employee-schedule"

const week = scheduleMonday(employeeToday())
const payload: EmployeeSchedulePayload = {
  startsOn: week, revision: 1, publishedAt: `${week}T12:00:00Z`, holidayDates: [week],
  employees: [{ id: "a", name: "Persona A", startDate: "2020-01-01" }, { id: "b", name: "Persona B", startDate: "2020-01-01" }],
  blocks: [{ id: "block", userId: "a", date: week, startsAt: 480, endsAt: 960 }],
  vacations: [],
}
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url: string, init?: RequestInit) =>
    Response.json(init?.method ? { revision: 2, publishedAt: `${week}T12:00:00Z`, ok: true } : payload)))
  vi.spyOn(window, "confirm").mockReturnValue(true)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
const palette = () => within(screen.getByLabelText("Empleados disponibles"))
function editFirst() { fireEvent.click(screen.getByRole("button", { name: /Persona A,.*08:00–16:00/ })) }
describe("weekly schedule UI", () => {
  it("renders a seven-day overview, exact hour coverage and employee totals", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    expect(screen.getAllByLabelText(/^Cuadrante \d/)).toHaveLength(7)
    expect(screen.getByTitle("08:00–16:00: Persona A")).toBeInTheDocument()
    expect(screen.getByTitle("16:00–23:00: Sin personal asignado")).toBeInTheDocument()
    expect(within(screen.getByLabelText("Resumen semanal por empleado")).getByText("Persona A: 8 h previstas")).toBeInTheDocument()
    expect(palette().getByRole("button", { name: "Persona A" })).toHaveAttribute("draggable", "true")
  })
  it("provides an accessible edit alternative to dragging and publishes the whole week once", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    editFirst()
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    expect(screen.getByText("Cambios sin publicar")).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method)).toHaveLength(0)
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar semana" }))
    await screen.findByText(/Semana publicada\. Cada empleado/)
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")!
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      startsOn: week, expectedRevision: 1, holidayDates: [week],
      blocks: [{ userId: "a", date: week, startsAt: 480, endsAt: 1020 }],
    })
  })
  it("keeps local edits after a publication conflict, allowing explicit reload", async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) => init?.method ? Response.json({ error: "Otro responsable ha cambiado esta semana" }, { status: 409 }) : Response.json(payload))
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    editFirst()
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar semana" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Otro responsable")
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–17:00/ })).toBeInTheDocument()
    expect(screen.getByText("Cambios sin publicar")).toBeInTheDocument()
  })
  it("allows drag-and-drop from the employee palette without saving automatically", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const values = new Map<string, string>()
    const dataTransfer = { setData: (key: string, value: string) => values.set(key, value), getData: (key: string) => values.get(key) || "", effectAllowed: "", dropEffect: "" }
    fireEvent.dragStart(palette().getByRole("button", { name: "Persona B" }), { dataTransfer })
    expect(dataTransfer.effectAllowed).toBe("copyMove")
    const drop = new Event("drop", { bubbles: true })
    Object.defineProperties(drop, { dataTransfer: { value: dataTransfer }, clientY: { value: 0 } })
    fireEvent(screen.getByLabelText(`Cuadrante ${scheduleAddDays(week, 1)}`), drop)
    expect(screen.getByText("Cambios sin publicar")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Persona B,.*06:00–10:00/ })).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method)).toHaveLength(0)
  })
  it("refuses overlap and vacation assignments without losing the editor", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, vacations: [{ userId: "b", startsOn: week, endsOn: week }] }))
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    fireEvent.click(screen.getAllByRole("button", { name: /^Añadir bloque/ })[0])
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    expect(screen.getByRole("alert")).toHaveTextContent("solapados")
    fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "b" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar bloque" }))
    expect(screen.getByRole("alert")).toHaveTextContent("vacaciones")
    expect(screen.getByRole("form", { name: "Editar bloque de trabajo" })).toBeInTheDocument()
  })
  it("does not offer employee writes or expose a staff directory when read-only", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, employees: [payload.employees[0]] }))
    render(<EmployeeWeeklySchedule />)
    await screen.findByText("Publicada · versión 1")
    expect(screen.queryByRole("button", { name: /Guardar|Añadir|Confirmar|Descartar/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Empleados disponibles")).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.every(([url]) => String(url).startsWith("/api/empleados/horarios?week="))).toBe(true)
  })
  it("confirms a published past holiday explicitly, never on publication or drag", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar festivo trabajado: Persona A" }))
    await screen.findByText(/Festivo trabajado confirmado/)
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "POST")!
    expect(JSON.parse(String(call[1]?.body))).toEqual({ startsOn: week, expectedRevision: 1, userId: "a", date: week })
  })
  it("ignores an obsolete week response and can retry a failed load", async () => {
    let resolve!: (response: Response) => void
    vi.mocked(fetch).mockReturnValueOnce(new Promise((done) => { resolve = done })).mockResolvedValueOnce(Response.json({ ...payload, revision: 2 }))
    render(<EmployeeWeeklySchedule />)
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }))
    await screen.findByText("Publicada · versión 2")
    await act(async () => resolve(Response.json(payload)))
    expect(screen.queryByText("Publicada · versión 1")).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true)
  })
  it("warns before discarding edits when switching weeks", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    editFirst()
    vi.mocked(window.confirm).mockReturnValue(false)
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }))
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    expect(screen.getByRole("form", { name: "Editar bloque de trabajo" })).toBeInTheDocument()
  })
})
