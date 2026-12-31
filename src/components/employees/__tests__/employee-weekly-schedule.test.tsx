import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import EmployeeWeeklySchedule from "../employee-weekly-schedule"
import { employeeToday } from "@/lib/employee-profile"
import { scheduleAddDays, scheduleMonday, type EmployeeSchedulePayload } from "@/lib/employee-schedule"

const week = scheduleMonday(employeeToday())
const pointerMethods = ["setPointerCapture", "hasPointerCapture", "releasePointerCapture"] as const
const pointerDescriptors = pointerMethods.map((key) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, key))
const payload: EmployeeSchedulePayload = {
  startsOn: week, revision: 1, publishedAt: `${week}T12:00:00Z`, holidayDates: [week],
  employees: [{ id: "a", name: "Persona A", startDate: "2020-01-01" }, { id: "b", name: "Persona B", startDate: "2020-01-01" }],
  blocks: [{ id: "block", userId: "a", date: week, startsAt: 480, endsAt: 960 }],
  vacations: [],
}
beforeEach(() => {
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    pointerId: number
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 1 }
  })
  for (const key of pointerMethods) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, value: vi.fn(() => key === "hasPointerCapture") })
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url: string, init?: RequestInit) =>
    Response.json(init?.method ? { revision: 2, publishedAt: `${week}T12:00:00Z`, ok: true } : payload)))
  vi.spyOn(window, "confirm").mockReturnValue(true)
})
afterEach(() => {
  vi.unstubAllGlobals(); vi.restoreAllMocks()
  pointerMethods.forEach((key, index) => {
    const descriptor = pointerDescriptors[index]
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
    else Reflect.deleteProperty(HTMLElement.prototype, key)
  })
})
const palette = () => within(screen.getByLabelText("Empleados disponibles"))
function editFirst() { fireEvent.click(screen.getByRole("button", { name: /Persona A,.*08:00–16:00/ })) }
describe("weekly schedule UI", () => {
  it("renders a seven-day overview, exact hour coverage and employee totals", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    expect(screen.getAllByLabelText(/^Cuadrante \d/)).toHaveLength(7)
    expect(screen.getByTitle("08:00–16:00: Persona A")).toBeInTheDocument()
    expect(screen.getByTitle("16:00–21:30: Sin personal asignado")).toBeInTheDocument()
    expect(screen.getByText("06:30–21:30")).toBeInTheDocument()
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
      team: "COFFEE_SHOP", startsOn: week, expectedRevision: 1, holidayDates: [week],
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
    expect(screen.getByRole("button", { name: /Persona B,.*06:30–10:30/ })).toBeInTheDocument()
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
  it("loads a selected employee in read-only mode even when the caller can manage the team", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, employees: [payload.employees[0]] }))
    render(<EmployeeWeeklySchedule manage userId="a" />)
    await screen.findByText("Publicada · versión 1")
    expect(fetch).toHaveBeenCalledWith(`/api/empleados/horarios?week=${week}&userId=a`, expect.any(Object))
    expect(screen.queryByRole("button", { name: /Guardar|Añadir|Confirmar|Ajustar/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Empleados disponibles")).not.toBeInTheDocument()
    expect(screen.queryByText("Persona B")).not.toBeInTheDocument()
    expect(screen.getByText(/Solo se muestran los turnos publicados de esta persona/)).toBeInTheDocument()
  })
  it("cancels the previous personal schedule request when the selected employee changes", async () => {
    let resolve!: (response: Response) => void
    vi.mocked(fetch).mockReturnValueOnce(new Promise((done) => { resolve = done }))
      .mockResolvedValueOnce(Response.json({ ...payload, employees: [payload.employees[1]], blocks: [{ ...payload.blocks[0], userId: "b" }] }))
    const { rerender } = render(<EmployeeWeeklySchedule userId="a" />)
    rerender(<EmployeeWeeklySchedule userId="b" />)
    await screen.findByText("Publicada · versión 1")
    expect(screen.getByRole("button", { name: /Persona B,.*08:00–16:00/ })).toBeInTheDocument()
    await act(async () => resolve(Response.json({ ...payload, employees: [payload.employees[0]] })))
    expect(screen.queryByRole("button", { name: /Persona A,/ })).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(vi.mocked(fetch).mock.calls[1][0]).toBe(`/api/empleados/horarios?week=${week}&userId=b`)
  })
  it("reports an empty personal week without displaying legacy attendance rows", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, employees: [payload.employees[0]], blocks: [] }))
    render(<EmployeeWeeklySchedule userId="a" />)
    await screen.findByText("No hay turnos publicados para esta persona en la semana seleccionada.")
    expect(screen.queryByRole("button", { name: /Persona A,/ })).not.toBeInTheDocument()
  })
  it("confirms a published past holiday explicitly, never on publication or drag", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar festivo trabajado: Persona A" }))
    await screen.findByText(/Festivo trabajado confirmado/)
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "POST")!
    expect(JSON.parse(String(call[1]?.body))).toEqual({ team: "COFFEE_SHOP", startsOn: week, expectedRevision: 1, userId: "a", date: week })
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
  it("previews a pointer resize and applies it on release, without a form or automatic publication", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const handle = screen.getByRole("button", { name: /^Ajustar salida de Persona A/ })
    fireEvent.pointerDown(handle, { clientY: 100, button: 0, pointerId: 7 })
    fireEvent.pointerMove(handle, { clientY: 127, pointerId: 7 })
    expect(screen.getByRole("status")).toHaveTextContent("08:00–17:00")
    expect(screen.getByRole("button", { name: "Guardar y publicar semana" })).toBeDisabled()
    expect(within(screen.getByLabelText("Resumen semanal por empleado")).getByText("Persona A: 9 h previstas")).toBeInTheDocument()
    fireEvent.pointerUp(handle, { clientY: 127, pointerId: 7 })
    expect(screen.getByText("Cambios sin publicar")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–17:00/ })).toBeInTheDocument()
    expect(screen.queryByRole("form")).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method)).toHaveLength(0)
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar semana" }))
    await screen.findByText(/Semana publicada\. Cada empleado/)
    const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")!
    expect(JSON.parse(String(call[1]?.body)).blocks[0]).toMatchObject({ startsAt: 480, endsAt: 1020 })
  })
  it("resizes the entry by keyboard, clamps it at 06:30 and does not open the editor", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const handle = screen.getByRole("button", { name: /^Ajustar entrada de Persona A/ })
    for (let step = 0; step < 10; step++) fireEvent.keyDown(handle, { key: "ArrowUp" })
    expect(screen.getByRole("button", { name: /Persona A,.*06:30–16:00/ })).toBeInTheDocument()
    expect(screen.queryByRole("form")).not.toBeInTheDocument()
    fireEvent.keyDown(handle, { key: "ArrowDown" })
    expect(screen.getByRole("button", { name: /Persona A,.*06:45–16:00/ })).toBeInTheDocument()
  })
  it("can resize directly from an unchanged open editor without an extra confirmation", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    editFirst()
    const handle = screen.getByRole("button", { name: /^Ajustar salida de Persona A/ })
    fireEvent.pointerDown(handle, { clientY: 100, button: 0, pointerId: 7 })
    fireEvent.pointerUp(handle, { clientY: 127, pointerId: 7 })
    expect(screen.queryByRole("form")).not.toBeInTheDocument()
    expect(window.confirm).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–17:00/ })).toBeInTheDocument()
  })
  it("preserves unapplied form changes when the user declines a direct resize", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    editFirst()
    fireEvent.change(screen.getByLabelText("Hora de salida"), { target: { value: "17:00" } })
    vi.mocked(window.confirm).mockReturnValue(false)
    fireEvent.pointerDown(screen.getByRole("button", { name: /^Ajustar salida de Persona A/ }), { clientY: 100, button: 0, pointerId: 7 })
    expect(screen.getByLabelText("Hora de salida")).toHaveValue("17:00")
    expect(screen.queryByText(/Ajustando bloque:/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–16:00/ })).toBeInTheDocument()
  })
  it("does not mark a simple click on a resize handle as an edit", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const handle = screen.getByRole("button", { name: /^Ajustar salida de Persona A/ })
    fireEvent.pointerDown(handle, { clientY: 100, button: 0, pointerId: 7 })
    fireEvent.pointerUp(handle, { clientY: 100, pointerId: 7 })
    fireEvent.click(handle)
    expect(screen.queryByText("Cambios sin publicar")).not.toBeInTheDocument()
    expect(screen.queryByRole("form")).not.toBeInTheDocument()
  })
  it.each(["pointerCancel", "lostPointerCapture", "Escape"])("rolls back a resize on %s without marking the week dirty", async (cancel) => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const handle = screen.getByRole("button", { name: /^Ajustar salida de Persona A/ })
    fireEvent.pointerDown(handle, { clientY: 100, button: 0, pointerId: 7 })
    fireEvent.pointerMove(handle, { clientY: 127, pointerId: 7 })
    if (cancel === "pointerCancel") fireEvent.pointerCancel(handle, { clientY: 127, pointerId: 7 })
    else if (cancel === "lostPointerCapture") fireEvent.lostPointerCapture(handle, { pointerId: 7 })
    else fireEvent.keyDown(handle, { key: "Escape" })
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–16:00/ })).toBeInTheDocument()
    expect(screen.queryByText("Cambios sin publicar")).not.toBeInTheDocument()
  })
  it("stops a pointer resize at 21:30 and ignores a different pointer", async () => {
    render(<EmployeeWeeklySchedule manage />)
    await screen.findByText("Publicada · versión 1")
    const handle = screen.getByRole("button", { name: /^Ajustar salida de Persona A/ })
    fireEvent.pointerDown(handle, { clientY: 100, button: 0, pointerId: 7 })
    fireEvent.pointerMove(handle, { clientY: 2000, pointerId: 8 })
    expect(screen.getByRole("status")).toHaveTextContent("08:00–16:00")
    fireEvent.pointerUp(handle, { clientY: 2000, pointerId: 7 })
    expect(screen.getByRole("button", { name: /Persona A,.*08:00–21:30/ })).toBeInTheDocument()
  })
  it("does not provide resize controls to employees and preserves legacy hours in view", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...payload, blocks: [{ ...payload.blocks[0], startsAt: 360, endsAt: 1350 }] }))
    render(<EmployeeWeeklySchedule />)
    await screen.findByText("Publicada · versión 1")
    expect(screen.queryByRole("button", { name: /^Ajustar/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Persona A,.*06:00–22:30/ })).toBeInTheDocument()
    expect(screen.getByText(/Hay horarios anteriores fuera de/)).toBeInTheDocument()
  })
})
