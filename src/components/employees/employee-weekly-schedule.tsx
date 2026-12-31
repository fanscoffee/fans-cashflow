"use client"

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react"
import { employeeDateSchema, employeeToday } from "@/lib/employee-profile"
import { employeeTeamLabels, type EmployeeTeam } from "@/lib/employee-team"
import {
  publishScheduleSchema, resizeScheduleBlock, scheduleAddDays, scheduleBlocksOverlap, scheduleLanes, scheduleMinutes, scheduleSegments,
  scheduleClosingMinute, scheduleMonday, scheduleOpeningMinute, scheduleResizeStep, scheduleTime,
  type EmployeeSchedulePayload, type ScheduleBlock, type ScheduleResizeEdge,
} from "@/lib/employee-schedule"

const colors = ["#dbeafe", "#dcfce7", "#fef3c7", "#fce7f3", "#ede9fe", "#cffafe", "#ffedd5"]
const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Madrid" })
type Editor = { id: string | null; userId: string; date: string; start: string; end: string }
type Resize = { original: ScheduleBlock; preview: ScheduleBlock; edge: ScheduleResizeEdge; startY: number; pointerId: number }
const minuteScale = 0.45

export default function EmployeeWeeklySchedule({ manage: requestedManage = false, userId, team }: { manage?: boolean; userId?: string; team?: EmployeeTeam }) {
  const manage = requestedManage && !userId
  const [week, setWeek] = useState(() => scheduleMonday(employeeToday()))
  const [data, setData] = useState<EmployeeSchedulePayload | null>(null)
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([])
  const [holidays, setHolidays] = useState<string[]>([])
  const [selected, setSelected] = useState("")
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [resizing, setResizing] = useState<Resize | null>(null)
  const [otherTeamChanged, setOtherTeamChanged] = useState(false)
  const sequence = useRef(0)
  const editorRef = useRef<HTMLSelectElement>(null)

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setData(null); setError(""); setEditor(null)
    void (async () => {
      try {
        const response = await fetch(`/api/empleados/horarios?week=${week}${userId ? `&userId=${encodeURIComponent(userId)}` : manage && team ? `&team=${team}` : ""}`, { cache: "no-store", signal: controller.signal })
        const result = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(result.error || "No se pudo cargar la semana")
        const value = result as EmployeeSchedulePayload
        setData(value); setBlocks(value.blocks); setHolidays(value.holidayDates); setDirty(false)
        setOtherTeamChanged(false)
        setSelected((current) => value.employees.some((employee) => employee.id === current) ? current : value.employees[0]?.id || "")
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar la semana") }
      finally { if (!controller.signal.aborted) setLoading(false) }
    })()
    return () => controller.abort()
  }, [week, revision, userId, manage, team])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!dirty && !editor && !resizing) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    window.addEventListener("beforeunload", beforeUnload)
    return () => window.removeEventListener("beforeunload", beforeUnload)
  }, [dirty, editor, resizing])
  useEffect(() => { if (editor) editorRef.current?.focus() }, [editor])
  useEffect(() => {
    const changed = (event: Event) => {
      const publishedTeam = (event as CustomEvent<EmployeeTeam>).detail
      if (!manage || publishedTeam !== (team ?? data?.team ?? "COFFEE_SHOP")) setOtherTeamChanged(true)
    }
    window.addEventListener("employee-schedule-published", changed)
    return () => window.removeEventListener("employee-schedule-published", changed)
  }, [manage, team, data?.team])

  function navigate(date: string) {
    if (!employeeDateSchema.safeParse(date).success) return
    const next = scheduleMonday(date)
    if (next === week || saving || resizing || ((dirty || editor) && !window.confirm("Hay cambios sin publicar. ¿Descartarlos y cambiar de semana?"))) return
    setDirty(false); setMessage(""); setWeek(next)
  }
  const days = Array.from({ length: 7 }, (_, index) => scheduleAddDays(week, index))
  const names = new Map(data?.employees.map((employee) => [employee.id, employee.name || "Empleado"]) ?? [])
  const color = (userId: string) => colors[Math.max(0, data?.employees.findIndex((employee) => employee.id === userId) ?? 0) % colors.length]
  function vacation(userId: string, date: string) {
    return data?.vacations.some((period) => period.userId === userId && date >= period.startsOn && date <= period.endsOn)
  }
  function changeBlocks(next: ScheduleBlock[]) {
    const result = publishScheduleSchema.safeParse({ startsOn: week, expectedRevision: data?.revision ?? 0, holidayDates: holidays, blocks: next })
    if (!result.success) { setError(result.error.issues[0].message); return false }
    if (next.some((block) => data?.referenceBlocks?.some((reference) => scheduleBlocksOverlap(block, reference)))) {
      setError("Esta persona ya tiene un turno publicado en el otro equipo a esa hora. Corrige el horario o recarga ambos calendarios."); return false
    }
    if (next.some((block) => vacation(block.userId, block.date))) { setError("No puedes asignar trabajo durante vacaciones registradas."); return false }
    if (next.some((block) => {
      const employee = data?.employees.find((person) => person.id === block.userId)
      return !employee?.startDate || block.date < employee.startDate
    })) { setError("Configura la fecha de entrada y no asignes trabajo anterior al alta."); return false }
    setBlocks(next); setDirty(true); setError(""); setMessage("")
    return true
  }
  function openEditor(date: string, startsAt = scheduleOpeningMinute) {
    if (!manage || saving || resizing) return
    setEditor({ id: null, userId: selected, date, start: scheduleTime(startsAt), end: scheduleTime(Math.min(scheduleClosingMinute, startsAt + 4 * 60)) })
  }
  function prepareDirectResize() {
    if (!editor) return true
    const original = blocks.find((block) => block.id === editor.id)
    const unchanged = original && original.userId === editor.userId && original.date === editor.date
      && original.startsAt === scheduleMinutes(editor.start) && original.endsAt === scheduleMinutes(editor.end)
    if (!unchanged && !window.confirm("Hay cambios en el formulario sin aplicar. ¿Descartarlos y ajustar el bloque directamente?")) return false
    setEditor(null)
    return true
  }
  function startResize(event: ReactPointerEvent<HTMLButtonElement>, block: ScheduleBlock, edge: ScheduleResizeEdge) {
    if (!manage || saving || resizing || event.button !== 0 || !prepareDirectResize()) return
    event.preventDefault(); event.stopPropagation()
    const value = { original: block, preview: block, edge, startY: event.clientY, pointerId: event.pointerId }
    setResizing(value)
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function updateResize(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = resizing
    if (!current || current.pointerId !== event.pointerId) return
    event.preventDefault()
    const preview = resizeScheduleBlock(current.original, current.edge, (event.clientY - current.startY) / minuteScale, [...blocks, ...(data?.referenceBlocks ?? [])])
    const next = { ...current, preview }
    setResizing(next)
  }
  function endResize(event: ReactPointerEvent<HTMLButtonElement>, cancel = false) {
    const current = resizing
    if (!current || current.pointerId !== event.pointerId) return
    event.preventDefault(); event.stopPropagation()
    const preview = resizeScheduleBlock(current.original, current.edge, (event.clientY - current.startY) / minuteScale, [...blocks, ...(data?.referenceBlocks ?? [])])
    setResizing(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (!cancel && (preview.startsAt !== current.original.startsAt || preview.endsAt !== current.original.endsAt)) {
      changeBlocks(blocks.map((block) => block.id === preview.id ? preview : block))
    }
  }
  function lostResizeCapture(event: ReactPointerEvent<HTMLButtonElement>) {
    if (resizing?.pointerId === event.pointerId) setResizing(null)
  }
  function resizeKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, block: ScheduleBlock, edge: ScheduleResizeEdge) {
    if (event.key === "Escape" && resizing) { setResizing(null); event.preventDefault(); return }
    if (resizing || !["ArrowUp", "ArrowDown"].includes(event.key)) return
    event.preventDefault()
    if (!prepareDirectResize()) return
    const next = resizeScheduleBlock(block, edge, event.key === "ArrowUp" ? -scheduleResizeStep : scheduleResizeStep, [...blocks, ...(data?.referenceBlocks ?? [])])
    if (next.startsAt !== block.startsAt || next.endsAt !== block.endsAt) changeBlocks(blocks.map((item) => item.id === block.id ? next : item))
  }
  async function publish() {
    if (!data || saving || editor || resizing) return
    setSaving(true); setError(""); setMessage("")
    try {
      const response = await fetch("/api/empleados/horarios", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team: team ?? data.team ?? "COFFEE_SHOP", startsOn: week, expectedRevision: data.revision, holidayDates: holidays, blocks: blocks.map(({ userId, date, startsAt, endsAt }) => ({ userId, date, startsAt, endsAt })) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo publicar la semana")
      setData({ ...data, revision: result.revision, publishedAt: result.publishedAt, blocks, holidayDates: holidays })
      setDirty(false); setMessage("Semana publicada. Cada empleado ya puede consultar su propio horario.")
      window.dispatchEvent(new CustomEvent("employee-schedule-published", { detail: team ?? data.team ?? "COFFEE_SHOP" }))
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo publicar la semana") }
    finally { setSaving(false) }
  }
  async function confirmHoliday(userId: string, date: string) {
    if (!data || saving || dirty || resizing || !window.confirm(`¿Confirmar que ${names.get(userId)} trabajó el festivo del ${dateLabel(date)}? Generará 1 día libre; repetir la confirmación no duplica el día.`)) return
    setSaving(true); setError(""); setMessage("")
    try {
      const response = await fetch("/api/empleados/horarios", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team: team ?? data.team ?? "COFFEE_SHOP", startsOn: week, expectedRevision: data.revision, userId, date }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo confirmar el festivo")
      setMessage(result.alreadyConfirmed ? "Ese festivo ya estaba confirmado. No se ha duplicado el día libre." : "Festivo trabajado confirmado: genera 1 día libre en el saldo del año correspondiente.")
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo confirmar el festivo") }
    finally { setSaving(false) }
  }

  const visibleBlocks = resizing ? blocks.map((block) => block.id === resizing.original.id ? resizing.preview : block) : blocks
  const references = manage ? data?.referenceBlocks ?? [] : []
  const referenceIds = new Set(references.map((block) => block.id))
  const renderedBlocks = [...visibleBlocks, ...references]
  const personalTeams = new Set([...(data?.employees.flatMap((employee) => employee.teams ?? []) ?? []), ...blocks.flatMap((block) => block.team ? [block.team] : [])])
  const blockOrder = new Map(blocks.map((block, index) => [block.id, index]))
  // La vista habitual es 06:30–21:30; nunca oculta ni recorta registros anteriores.
  const from = Math.min(scheduleOpeningMinute, ...renderedBlocks.map((block) => Math.floor(block.startsAt / 15) * 15))
  const to = Math.max(scheduleClosingMinute, ...renderedBlocks.map((block) => Math.ceil(block.endsAt / 15) * 15))
  const scale = minuteScale
  const height = (to - from) * scale
  const hourLabels = [from, ...Array.from({ length: 24 }, (_, hour) => hour * 60).filter((minute) => minute > from && minute < to), to]

  return <section className="ui-panel space-y-4" aria-label={manage ? "Planificador semanal del equipo" : "Mi horario semanal"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">{manage ? `Cuadrante semanal${team ? ` — ${employeeTeamLabels[team]}` : ""}` : "Mi horario publicado"}</h2>
        <p className="text-sm text-gray-600">{dateLabel(week)} — {dateLabel(days[6])}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ui-button" disabled={saving || !!resizing} onClick={() => navigate(scheduleAddDays(week, -7))}>Semana anterior</button>
        <label className="text-sm">Semana del<input aria-label="Semana del" type="date" value={week} disabled={saving || !!resizing} onChange={(event) => navigate(event.target.value)} /></label>
        <button type="button" className="ui-button" disabled={saving || !!resizing} onClick={() => navigate(scheduleAddDays(week, 7))}>Semana siguiente</button>
        <button type="button" className="ui-button" disabled={saving || !!resizing} onClick={() => navigate(employeeToday())}>Hoy</button>
      </div>
    </div>
    {error && <p role="alert" className="ui-notice ui-notice-error">{error}</p>}
    {message && <p role="status" className="ui-notice ui-notice-success">{message}</p>}
    {otherTeamChanged && <p role="status" className="ui-notice ui-notice-warning">Se ha publicado otro calendario. Recarga la semana para actualizar las referencias; tus cambios locales se conservan hasta que decidas descartarlos.</p>}
    {loading ? <p role="status">Cargando semana...</p> : !data ? <button className="ui-button" onClick={() => setRevision((value) => value + 1)}>Reintentar semana</button> : <>
      {!manage && data.publishedAt && !blocks.length && <p className="text-sm text-gray-600">No hay turnos publicados para esta persona en la semana seleccionada.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{dirty ? "Cambios sin publicar" : data.publishedAt ? data.combined && personalTeams.size > 1 ? "Horario combinado publicado · Cafetería y Obrador" : `Publicada · versión ${data.revision}` : "Semana sin publicar"}
          {!manage && !data.publishedAt && " · El responsable aún no ha publicado horarios."}</p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">Horario del local: <strong>06:30–21:30</strong></p>
          {manage && <>
            <button type="button" className="ui-button" disabled={saving || !!resizing} onClick={() => {
              if ((!dirty && !editor) || window.confirm("¿Descartar tus cambios y recargar la semana publicada?")) { setDirty(false); setRevision((value) => value + 1) }
            }}>Recargar semana</button>
            <button type="button" className="ui-button" disabled={saving || !dirty || !!resizing} onClick={() => {
              if (!window.confirm("¿Descartar todos los cambios sin publicar?")) return
              setBlocks(data.blocks); setHolidays(data.holidayDates); setDirty(false); setEditor(null); setError("")
            }}>Descartar cambios</button>
            <button type="button" className="ui-button ui-button-primary" disabled={saving || !dirty || !!editor || !!resizing} onClick={() => void publish()}>{saving ? "Publicando..." : "Guardar y publicar semana"}</button>
          </>}
          {!manage && <button type="button" className="ui-button" onClick={() => setRevision((value) => value + 1)}>Actualizar mi horario</button>}
        </div>
      </div>
      {manage && <div className="space-y-2">
        <p className="text-sm text-gray-600">Arrastra una persona a un día/hora. Estira el borde superior o inferior del bloque para cambiar entrada o salida, en pasos de 15 minutos. Arrastra el centro para moverlo; púlsalo para editar otros detalles. Las ediciones no son visibles hasta publicar.</p>
        <div className="flex flex-wrap gap-2" aria-label="Empleados disponibles">
          {data.employees.map((employee) => <button key={employee.id} type="button" disabled={saving || !!resizing || !employee.startDate}
            draggable={!saving && !resizing && !!employee.startDate} aria-pressed={selected === employee.id}
            className={`rounded-md border px-3 py-2 text-sm text-gray-900 ${selected === employee.id ? "ring-2 ring-blue-600" : ""}`}
            style={{ backgroundColor: color(employee.id) }}
            onClick={() => setSelected(employee.id)}
            onDragStart={(event) => { event.dataTransfer.setData("application/x-employee-schedule", JSON.stringify({ userId: employee.id })); event.dataTransfer.effectAllowed = "copyMove" }}>
            {employee.name || "Empleado"}{(employee.teams?.length ?? 0) > 1 && " · Compartida"}{!employee.startDate && " · falta fecha de entrada"}
          </button>)}
        </div>
      </div>}
      {references.length > 0 && <p className="text-xs text-gray-600">Los bloques grises con «Solo consulta» son turnos publicados en el otro equipo para personas de esta plantilla. No se pueden editar aquí ni suman a la cobertura de este equipo. El servidor vuelve a comprobar los dos calendarios al publicar.</p>}
      {resizing && <p role="status" className="text-sm font-semibold text-blue-800">Ajustando bloque: {scheduleTime(resizing.preview.startsAt)}–{scheduleTime(resizing.preview.endsAt)}. Suelta para aplicar; Escape para cancelar.</p>}
      {(from < scheduleOpeningMinute || to > scheduleClosingMinute) && <p className="text-xs text-amber-800">Hay horarios anteriores fuera de 06:30–21:30. Se muestran completos, sin modificarlos automáticamente.</p>}
      {blocks.some((block) => vacation(block.userId, block.date)) && <p role="alert" className="ui-notice ui-notice-error">El cuadrante contiene trabajo durante vacaciones. Esos bloques no cuentan como cobertura disponible; corrígelos antes de publicar.</p>}
      {editor && manage && <form className="space-y-3 rounded-lg border-2 border-blue-500 bg-blue-50 p-4" aria-label="Editar bloque de trabajo" onSubmit={(event) => {
        event.preventDefault()
        const value = { id: editor.id || `local-${++sequence.current}`, userId: editor.userId, date: editor.date, startsAt: scheduleMinutes(editor.start), endsAt: scheduleMinutes(editor.end) }
        const next = [...blocks.filter((block) => block.id !== editor.id), value]
        if (changeBlocks(next)) setEditor(null)
      }}>
        <h3 className="font-semibold">{editor.id ? "Editar bloque" : "Nuevo bloque de trabajo"}</h3>
        <div className="flex flex-wrap items-end gap-3">
          <label>Persona<select ref={editorRef} required value={editor.userId} onChange={(event) => setEditor({ ...editor, userId: event.target.value })}><option value="">Selecciona empleado</option>{data.employees.map((employee) => <option key={employee.id} value={employee.id} disabled={!employee.startDate}>{employee.name || "Empleado"}</option>)}</select></label>
          <label>Fecha del bloque<input required type="date" min={week} max={days[6]} value={editor.date} onChange={(event) => setEditor({ ...editor, date: event.target.value })} /></label>
          <label>Hora de entrada<input required type="time" min="06:30" max="21:30" value={editor.start} onChange={(event) => setEditor({ ...editor, start: event.target.value })} /></label>
          <label>Hora de salida<input required type="time" min="06:30" max="21:30" value={editor.end} onChange={(event) => setEditor({ ...editor, end: event.target.value })} /></label>
          <button className="ui-button ui-button-primary">Aplicar bloque</button>
          <button type="button" className="ui-button" onClick={() => setEditor(null)}>Cancelar bloque</button>
          {editor.id && <button type="button" className="ui-button" onClick={() => { if (changeBlocks(blocks.filter((block) => block.id !== editor.id))) setEditor(null) }}>Eliminar bloque</button>}
        </div>
      </form>}
      <div className="overflow-x-auto">
        <div style={{ minWidth: 850 }}>
          <div className="grid gap-px" style={{ gridTemplateColumns: "48px repeat(7, minmax(0, 1fr))" }}>
            <div className="text-xs text-gray-500">Hora</div>
            {days.map((date) => <div key={date} className={`space-y-1 p-2 text-center text-xs ${holidays.includes(date) ? "bg-amber-100" : "bg-gray-100"}`}>
              <h3 className="font-semibold">{dateLabel(date)}</h3>
              {manage ? <label className="block"><input type="checkbox" checked={holidays.includes(date)} disabled={saving || !!resizing} onChange={(event) => {
                setHolidays(event.target.checked ? [...holidays, date] : holidays.filter((day) => day !== date)); setDirty(true); setMessage("")
              }} /> Festivo {dateLabel(date)}</label> : holidays.includes(date) && <p>Festivo</p>}
              <p>{scheduleTime(visibleBlocks.filter((block) => block.date === date).reduce((sum, block) => sum + block.endsAt - block.startsAt, 0))} h-persona</p>
              {manage && <button className="ui-button ui-button-small" disabled={saving || !!editor || !!resizing} onClick={() => openEditor(date)}>Añadir bloque {dateLabel(date)}</button>}
              {data.vacations.filter((period) => period.startsOn <= date && period.endsOn >= date).map((period) => <p key={`${period.userId}-${period.startsOn}`} className="text-orange-800">{names.get(period.userId)} · vacaciones</p>)}
              {manage && holidays.includes(date) && date <= employeeToday() && [...new Set(blocks.filter((block) => block.date === date).map((block) => block.userId))].map((userId) => <button key={userId} type="button" className="ui-button ui-button-small" disabled={saving || dirty || !!editor || !!resizing} onClick={() => void confirmHoliday(userId, date)}>
                Confirmar festivo trabajado: {names.get(userId)}
              </button>)}
            </div>)}
            <div className="relative text-[10px] text-gray-500" style={{ height }}>
              {hourLabels.map((minute) => <span className="absolute left-0" key={minute} style={{ top: (minute - from) * scale, transform: minute === to ? "translateY(-100%)" : undefined }}>{scheduleTime(minute)}</span>)}
            </div>
            {days.map((date) => <div key={date} aria-label={`Cuadrante ${date}`} className="relative border-x border-gray-200" style={{ height }}
              onDragOver={(event) => { if (manage && !saving && !editor && !resizing) { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }}
              onDrop={(event) => {
                if (!manage || saving || editor || resizing) return
                event.preventDefault()
                try {
                  const dragged = JSON.parse(event.dataTransfer.getData("application/x-employee-schedule")) as { id?: string; userId: string; offset?: number }
                  const existing = dragged.id ? blocks.find((block) => block.id === dragged.id) : null
                  const duration = existing ? existing.endsAt - existing.startsAt : 240
                  const point = Math.round((from + (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale - (dragged.offset || 0)) / 15) * 15
                  if (!Number.isFinite(point)) throw new Error("Posición no disponible")
                  if (existing && duration > scheduleClosingMinute - scheduleOpeningMinute) { setError("Este bloque supera la franja del local. Ajusta sus horas desde el formulario."); return }
                  const startsAt = Math.max(scheduleOpeningMinute, Math.min(scheduleClosingMinute - (existing ? duration : scheduleResizeStep), point))
                  changeBlocks([...blocks.filter((block) => block.id !== dragged.id), { id: dragged.id || `local-${++sequence.current}`, userId: dragged.userId, date, startsAt, endsAt: Math.min(scheduleClosingMinute, startsAt + duration) }])
                } catch { setError("No se pudo mover el bloque. Utiliza el formulario de edición.") }
              }}>
              {scheduleSegments(visibleBlocks.filter((block) => !vacation(block.userId, block.date)), date, from, to).map((segment) => {
                return <div key={segment.startsAt} className={`absolute inset-x-0 border-t border-gray-200 ${segment.userIds.length ? "bg-green-50" : "bg-gray-50"}`}
                  style={{ top: (segment.startsAt - from) * scale, height: (segment.endsAt - segment.startsAt) * scale, backgroundImage: "repeating-linear-gradient(to bottom, transparent, transparent 26px, #e5e7eb 26px, #e5e7eb 27px)" }}
                  title={`${scheduleTime(segment.startsAt)}–${scheduleTime(segment.endsAt)}: ${segment.userIds.length ? segment.userIds.map((id) => names.get(id)).join(", ") : "Sin personal asignado"}`}>
                  <span className="absolute right-0 text-[9px] text-gray-500">{segment.userIds.length || "—"}</span>
                </div>
              })}
              {scheduleLanes(renderedBlocks.filter((block) => block.date === date)).sort((a, b) => (blockOrder.get(a.block.id) ?? 0) - (blockOrder.get(b.block.id) ?? 0)).map(({ block, lane, columns }) => <div key={block.id}
                className={`absolute rounded border text-[11px] leading-tight text-gray-900 ${referenceIds.has(block.id) ? "border-dashed border-gray-500" : vacation(block.userId, date) ? "border-red-600" : resizing?.original.id === block.id ? "border-blue-700 ring-2 ring-blue-500" : "border-gray-400"}`}
                style={{ top: (block.startsAt - from) * scale, height: Math.max(12, (block.endsAt - block.startsAt) * scale), left: `${lane * 92 / columns}%`, width: `${92 / columns}%`, backgroundColor: referenceIds.has(block.id) ? "#e5e7eb" : color(block.userId) }}
                draggable={manage && !referenceIds.has(block.id) && !saving && !editor && !resizing}
                onDragStart={(event) => { if (resizing || referenceIds.has(block.id)) { event.preventDefault(); return }; event.dataTransfer.setData("application/x-employee-schedule", JSON.stringify({ id: block.id, userId: block.userId, offset: Math.max(0, (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale) })); event.dataTransfer.effectAllowed = "move" }}>
                <button type="button" className="h-full w-full overflow-hidden px-1 py-2 text-left"
                  aria-label={`${names.get(block.userId)}, ${dateLabel(date)}, ${scheduleTime(block.startsAt)}–${scheduleTime(block.endsAt)}${block.team ? ` · ${employeeTeamLabels[block.team]}` : ""}${referenceIds.has(block.id) ? " · Solo consulta" : ""}`}
                  title={`${names.get(block.userId)} · ${scheduleTime(block.startsAt)}–${scheduleTime(block.endsAt)}`}
                  aria-disabled={referenceIds.has(block.id) || !manage}
                  onClick={() => { if (manage && !referenceIds.has(block.id) && !saving && !editor && !resizing) setEditor({ id: block.id, userId: block.userId, date, start: scheduleTime(block.startsAt), end: scheduleTime(block.endsAt) }) }}>
                  <strong className="block">{names.get(block.userId)}</strong>{scheduleTime(block.startsAt)}–{scheduleTime(block.endsAt)}
                {block.team && <span className="block">{employeeTeamLabels[block.team]}{referenceIds.has(block.id) && " · Solo consulta"}</span>}
                {!referenceIds.has(block.id) && (manage ? holidays.includes(date) : block.holiday ?? holidays.includes(date)) && <span className="block">Festivo previsto</span>}
                {vacation(block.userId, date) && <span className="block font-bold">Conflicto: vacaciones</span>}
                </button>
                {manage && !referenceIds.has(block.id) && (["start", "end"] as const).map((edge) => <button key={edge} type="button" draggable={false}
                  aria-label={`Ajustar ${edge === "start" ? "entrada" : "salida"} de ${names.get(block.userId)} ${dateLabel(date)}`}
                  title="Arrastra para ajustar; flechas arriba/abajo: 15 minutos"
                  disabled={saving || (!!resizing && resizing.original.id !== block.id)}
                  className={`absolute inset-x-0 z-10 flex h-3 cursor-ns-resize touch-none items-center justify-center rounded bg-black/10 focus-visible:outline-2 focus-visible:outline-blue-700 ${edge === "start" ? "top-0" : "bottom-0"}`}
                  style={{ height: Math.min(12, Math.max(12, (block.endsAt - block.startsAt) * scale) / 3) }}
                  onPointerDown={(event) => startResize(event, block, edge)}
                  onPointerMove={updateResize}
                  onPointerUp={(event) => endResize(event)}
                  onPointerCancel={(event) => endResize(event, true)}
                  onLostPointerCapture={lostResizeCapture}
                  onClick={(event) => { event.preventDefault(); event.stopPropagation() }}
                  onKeyDown={(event) => resizeKeyDown(event, block, edge)}>
                  <span className="h-0.5 w-6 rounded bg-gray-600" aria-hidden="true" />
                </button>)}
              </div>)}
            </div>)}
          </div>
        </div>
      </div>
      {(data.combined || references.length > 0) && <div className="space-y-1 text-sm" aria-label="Horas previstas por equipo">
        {data.employees.map((employee) => {
          const all = [...visibleBlocks, ...references].filter((block) => block.userId === employee.id)
          const hours = (list: ScheduleBlock[]) => (list.reduce((sum, block) => sum + block.endsAt - block.startsAt, 0) / 60).toLocaleString("es-ES", { maximumFractionDigits: 2 })
          return <p key={employee.id}>{employee.name || "Empleado"} · Cafetería: {hours(all.filter((block) => (block.team ?? team ?? data.team) === "COFFEE_SHOP"))} h · Obrador: {hours(all.filter((block) => (block.team ?? team ?? data.team) === "BAKERY"))} h · Total: {hours(all)} h</p>
        })}
      </div>}
      <p className="text-xs text-gray-600">{manage
        ? "Verde: hay personal asignado; gris: sin bloques. El número indica personas simultáneas; los cambios de cobertura se calculan con las horas exactas. Franja del local: 06:30–21:30, sin mínimo de dotación configurado. Planificar un festivo no confirma asistencia ni genera días libres; el responsable confirma el trabajo tras realizarse, sin duplicar días por varios bloques."
        : "Solo se muestran los turnos publicados de esta persona. Son horas previstas, no un registro de asistencia."
      } Horario local Europe/Madrid.</p>
      <div className="flex flex-wrap gap-3 text-sm" aria-label="Resumen semanal por empleado">
        {data.employees.map((employee) => <p key={employee.id} className="rounded border px-3 py-2" style={{ backgroundColor: color(employee.id) }}>
          {employee.name || "Empleado"}: {(visibleBlocks.filter((block) => block.userId === employee.id).reduce((sum, block) => sum + block.endsAt - block.startsAt, 0) / 60).toLocaleString("es-ES", { maximumFractionDigits: 2 })} h previstas
        </p>)}
      </div>
    </>}
  </section>
}
