"use client"

import { useEffect, useRef, useState } from "react"
import { employeeDateSchema, employeeToday } from "@/lib/employee-profile"
import {
  publishScheduleSchema, scheduleAddDays, scheduleLanes, scheduleMinutes, scheduleSegments,
  scheduleMonday, scheduleTime, type EmployeeSchedulePayload, type ScheduleBlock,
} from "@/lib/employee-schedule"

const colors = ["#dbeafe", "#dcfce7", "#fef3c7", "#fce7f3", "#ede9fe", "#cffafe", "#ffedd5"]
const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Madrid" })
type Editor = { id: string | null; userId: string; date: string; start: string; end: string }

export default function EmployeeWeeklySchedule({ manage = false }: { manage?: boolean }) {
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
  const [viewStart, setViewStart] = useState(6)
  const [viewEnd, setViewEnd] = useState(23)
  const sequence = useRef(0)
  const editorRef = useRef<HTMLSelectElement>(null)

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setData(null); setError(""); setEditor(null)
    void (async () => {
      try {
        const response = await fetch(`/api/empleados/horarios?week=${week}`, { cache: "no-store", signal: controller.signal })
        const result = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(result.error || "No se pudo cargar la semana")
        const value = result as EmployeeSchedulePayload
        setData(value); setBlocks(value.blocks); setHolidays(value.holidayDates); setDirty(false)
        setSelected((current) => value.employees.some((employee) => employee.id === current) ? current : value.employees[0]?.id || "")
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar la semana") }
      finally { if (!controller.signal.aborted) setLoading(false) }
    })()
    return () => controller.abort()
  }, [week, revision])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!dirty && !editor) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    window.addEventListener("beforeunload", beforeUnload)
    return () => window.removeEventListener("beforeunload", beforeUnload)
  }, [dirty, editor])
  useEffect(() => { if (editor) editorRef.current?.focus() }, [editor])

  function navigate(date: string) {
    if (!employeeDateSchema.safeParse(date).success) return
    const next = scheduleMonday(date)
    if (next === week || saving || ((dirty || editor) && !window.confirm("Hay cambios sin publicar. ¿Descartarlos y cambiar de semana?"))) return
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
    if (next.some((block) => vacation(block.userId, block.date))) { setError("No puedes asignar trabajo durante vacaciones registradas."); return false }
    if (next.some((block) => {
      const employee = data?.employees.find((person) => person.id === block.userId)
      return !employee?.startDate || block.date < employee.startDate
    })) { setError("Configura la fecha de entrada y no asignes trabajo anterior al alta."); return false }
    setBlocks(next); setDirty(true); setError(""); setMessage("")
    return true
  }
  function openEditor(date: string, startsAt = 9 * 60) {
    if (!manage || saving) return
    setEditor({ id: null, userId: selected, date, start: scheduleTime(startsAt), end: scheduleTime(Math.min(1440, startsAt + 4 * 60)) })
  }
  async function publish() {
    if (!data || saving || editor) return
    setSaving(true); setError(""); setMessage("")
    try {
      const response = await fetch("/api/empleados/horarios", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startsOn: week, expectedRevision: data.revision, holidayDates: holidays, blocks: blocks.map(({ userId, date, startsAt, endsAt }) => ({ userId, date, startsAt, endsAt })) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo publicar la semana")
      setData({ ...data, revision: result.revision, publishedAt: result.publishedAt, blocks, holidayDates: holidays })
      setDirty(false); setMessage("Semana publicada. Cada empleado ya puede consultar su propio horario.")
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo publicar la semana") }
    finally { setSaving(false) }
  }
  async function confirmHoliday(userId: string, date: string) {
    if (!data || saving || dirty || !window.confirm(`¿Confirmar que ${names.get(userId)} trabajó el festivo del ${dateLabel(date)}? Generará 1 día libre; repetir la confirmación no duplica el día.`)) return
    setSaving(true); setError(""); setMessage("")
    try {
      const response = await fetch("/api/empleados/horarios", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startsOn: week, expectedRevision: data.revision, userId, date }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo confirmar el festivo")
      setMessage(result.alreadyConfirmed ? "Ese festivo ya estaba confirmado. No se ha duplicado el día libre." : "Festivo trabajado confirmado: genera 1 día libre en el saldo del año correspondiente.")
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo confirmar el festivo") }
    finally { setSaving(false) }
  }

  // La ventana se amplía siempre para no ocultar bloques fuera del horario visual.
  const from = Math.min(viewStart * 60, ...blocks.map((block) => Math.floor(block.startsAt / 60) * 60))
  const to = Math.max(viewEnd * 60, ...blocks.map((block) => Math.ceil(block.endsAt / 60) * 60))
  const scale = 0.45
  const height = (to - from) * scale

  return <section className="ui-panel space-y-4" aria-label={manage ? "Planificador semanal del equipo" : "Mi horario semanal"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">{manage ? "Cuadrante semanal" : "Mi horario publicado"}</h2>
        <p className="text-sm text-gray-600">{dateLabel(week)} — {dateLabel(days[6])}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ui-button" disabled={saving} onClick={() => navigate(scheduleAddDays(week, -7))}>Semana anterior</button>
        <label className="text-sm">Semana del<input aria-label="Semana del" type="date" value={week} disabled={saving} onChange={(event) => navigate(event.target.value)} /></label>
        <button type="button" className="ui-button" disabled={saving} onClick={() => navigate(scheduleAddDays(week, 7))}>Semana siguiente</button>
        <button type="button" className="ui-button" disabled={saving} onClick={() => navigate(employeeToday())}>Hoy</button>
      </div>
    </div>
    {error && <p role="alert" className="ui-notice ui-notice-error">{error}</p>}
    {message && <p role="status" className="ui-notice ui-notice-success">{message}</p>}
    {loading ? <p role="status">Cargando semana...</p> : !data ? <button className="ui-button" onClick={() => setRevision((value) => value + 1)}>Reintentar semana</button> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{dirty ? "Cambios sin publicar" : data.publishedAt ? `Publicada · versión ${data.revision}` : "Semana sin publicar"}
          {!manage && !data.publishedAt && " · El responsable aún no ha publicado horarios."}</p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">Mostrar desde<select value={viewStart} onChange={(event) => setViewStart(Number(event.target.value))}>{Array.from({ length: viewEnd }, (_, hour) => <option key={hour} value={hour}>{scheduleTime(hour * 60)}</option>)}</select></label>
          <label className="text-sm">Mostrar hasta<select value={viewEnd} onChange={(event) => setViewEnd(Number(event.target.value))}>{Array.from({ length: 24 - viewStart }, (_, index) => viewStart + index + 1).map((hour) => <option key={hour} value={hour}>{scheduleTime(hour * 60)}</option>)}</select></label>
          {manage && <>
            <button type="button" className="ui-button" disabled={saving} onClick={() => {
              if ((!dirty && !editor) || window.confirm("¿Descartar tus cambios y recargar la semana publicada?")) { setDirty(false); setRevision((value) => value + 1) }
            }}>Recargar semana</button>
            <button type="button" className="ui-button" disabled={saving || !dirty} onClick={() => {
              if (!window.confirm("¿Descartar todos los cambios sin publicar?")) return
              setBlocks(data.blocks); setHolidays(data.holidayDates); setDirty(false); setEditor(null); setError("")
            }}>Descartar cambios</button>
            <button type="button" className="ui-button ui-button-primary" disabled={saving || !dirty || !!editor} onClick={() => void publish()}>{saving ? "Publicando..." : "Guardar y publicar semana"}</button>
          </>}
        </div>
      </div>
      {manage && <div className="space-y-2">
        <p className="text-sm text-gray-600">Arrastra una persona a un día/hora o pulsa «Añadir bloque». Arrastra los bloques para moverlos; púlsalos para editar duración, empleado o día. Admite turnos partidos. Las ediciones no son visibles hasta publicar.</p>
        <div className="flex flex-wrap gap-2" aria-label="Empleados disponibles">
          {data.employees.map((employee) => <button key={employee.id} type="button" disabled={saving || !employee.startDate}
            draggable={!saving && !!employee.startDate} aria-pressed={selected === employee.id}
            className={`rounded-md border px-3 py-2 text-sm text-gray-900 ${selected === employee.id ? "ring-2 ring-blue-600" : ""}`}
            style={{ backgroundColor: color(employee.id) }}
            onClick={() => setSelected(employee.id)}
            onDragStart={(event) => { event.dataTransfer.setData("application/x-employee-schedule", JSON.stringify({ userId: employee.id })); event.dataTransfer.effectAllowed = "copyMove" }}>
            {employee.name || "Empleado"}{!employee.startDate && " · falta fecha de entrada"}
          </button>)}
        </div>
      </div>}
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
          <label>Hora de entrada<input required type="time" value={editor.start} onChange={(event) => setEditor({ ...editor, start: event.target.value })} /></label>
          <label>Hora de salida<input required type="text" inputMode="numeric" placeholder="HH:MM (hasta 24:00)" pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00" value={editor.end} onChange={(event) => setEditor({ ...editor, end: event.target.value })} /></label>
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
              {manage ? <label className="block"><input type="checkbox" checked={holidays.includes(date)} disabled={saving} onChange={(event) => {
                setHolidays(event.target.checked ? [...holidays, date] : holidays.filter((day) => day !== date)); setDirty(true); setMessage("")
              }} /> Festivo {dateLabel(date)}</label> : holidays.includes(date) && <p>Festivo</p>}
              <p>{scheduleTime(blocks.filter((block) => block.date === date).reduce((sum, block) => sum + block.endsAt - block.startsAt, 0))} h-persona</p>
              {manage && <button className="ui-button ui-button-small" disabled={saving || !!editor} onClick={() => openEditor(date)}>Añadir bloque {dateLabel(date)}</button>}
              {data.vacations.filter((period) => period.startsOn <= date && period.endsOn >= date).map((period) => <p key={`${period.userId}-${period.startsOn}`} className="text-orange-800">{names.get(period.userId)} · vacaciones</p>)}
              {manage && holidays.includes(date) && date <= employeeToday() && [...new Set(blocks.filter((block) => block.date === date).map((block) => block.userId))].map((userId) => <button key={userId} type="button" className="ui-button ui-button-small" disabled={saving || dirty || !!editor} onClick={() => void confirmHoliday(userId, date)}>
                Confirmar festivo trabajado: {names.get(userId)}
              </button>)}
            </div>)}
            <div className="relative text-[10px] text-gray-500" style={{ height }}>
              {Array.from({ length: (to - from) / 60 }, (_, index) => <span className="absolute left-0" key={index} style={{ top: index * 60 * scale }}>{scheduleTime(from + index * 60)}</span>)}
            </div>
            {days.map((date) => <div key={date} aria-label={`Cuadrante ${date}`} className="relative border-x border-gray-200" style={{ height }}
              onDragOver={(event) => { if (manage && !saving && !editor) { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }}
              onDrop={(event) => {
                if (!manage || saving || editor) return
                event.preventDefault()
                try {
                  const dragged = JSON.parse(event.dataTransfer.getData("application/x-employee-schedule")) as { id?: string; userId: string; offset?: number }
                  const existing = dragged.id ? blocks.find((block) => block.id === dragged.id) : null
                  const duration = existing ? existing.endsAt - existing.startsAt : 240
                  const point = Math.round((from + (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale - (dragged.offset || 0)) / 15) * 15
                  if (!Number.isFinite(point)) throw new Error("Posición no disponible")
                  const startsAt = Math.max(0, Math.min(1440 - duration, point))
                  changeBlocks([...blocks.filter((block) => block.id !== dragged.id), { id: dragged.id || `local-${++sequence.current}`, userId: dragged.userId, date, startsAt, endsAt: startsAt + duration }])
                } catch { setError("No se pudo mover el bloque. Utiliza el formulario de edición.") }
              }}>
              {scheduleSegments(blocks.filter((block) => !vacation(block.userId, block.date)), date, from, to).map((segment) => {
                return <div key={segment.startsAt} className={`absolute inset-x-0 border-t border-gray-200 ${segment.userIds.length ? "bg-green-50" : "bg-gray-50"}`}
                  style={{ top: (segment.startsAt - from) * scale, height: (segment.endsAt - segment.startsAt) * scale, backgroundImage: "repeating-linear-gradient(to bottom, transparent, transparent 26px, #e5e7eb 26px, #e5e7eb 27px)" }}
                  title={`${scheduleTime(segment.startsAt)}–${scheduleTime(segment.endsAt)}: ${segment.userIds.length ? segment.userIds.map((id) => names.get(id)).join(", ") : "Sin personal asignado"}`}>
                  <span className="absolute right-0 text-[9px] text-gray-500">{segment.userIds.length || "—"}</span>
                </div>
              })}
              {scheduleLanes(blocks.filter((block) => block.date === date)).map(({ block, lane, columns }) => <button type="button" key={block.id}
                aria-label={`${names.get(block.userId)}, ${dateLabel(date)}, ${scheduleTime(block.startsAt)}–${scheduleTime(block.endsAt)}`}
                title={`${names.get(block.userId)} · ${scheduleTime(block.startsAt)}–${scheduleTime(block.endsAt)}`}
                className={`absolute overflow-hidden rounded border p-1 text-left text-[11px] leading-tight text-gray-900 ${vacation(block.userId, date) ? "border-red-600" : "border-gray-400"}`}
                style={{ top: (block.startsAt - from) * scale, height: Math.max(12, (block.endsAt - block.startsAt) * scale), left: `${lane * 92 / columns}%`, width: `${92 / columns}%`, backgroundColor: color(block.userId) }}
                draggable={manage && !saving && !editor}
                onDragStart={(event) => { event.dataTransfer.setData("application/x-employee-schedule", JSON.stringify({ id: block.id, userId: block.userId, offset: Math.max(0, (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale) })); event.dataTransfer.effectAllowed = "move" }}
                onClick={() => { if (manage && !saving && !editor) setEditor({ id: block.id, userId: block.userId, date, start: scheduleTime(block.startsAt), end: scheduleTime(block.endsAt) }) }}>
                <strong className="block">{names.get(block.userId)}</strong>{scheduleTime(block.startsAt)}–{scheduleTime(block.endsAt)}
                {holidays.includes(date) && <span className="block">Festivo previsto</span>}
                {vacation(block.userId, date) && <span className="block font-bold">Conflicto: vacaciones</span>}
              </button>)}
            </div>)}
          </div>
        </div>
      </div>
      <p className="text-xs text-gray-600">{manage ? "Verde: hay personal asignado; gris: sin bloques. El número indica personas simultáneas; los cambios de cobertura se calculan con las horas exactas. No se ha definido un mínimo de dotación ni horario de apertura. " : ""}Horario local Europe/Madrid. Planificar un festivo no confirma asistencia ni genera días libres. El responsable confirma el festivo trabajado tras realizarse; se registra en el perfil y no se duplica aunque tenga varios bloques ese día.</p>
      <div className="flex flex-wrap gap-3 text-sm" aria-label="Resumen semanal por empleado">
        {data.employees.map((employee) => <p key={employee.id} className="rounded border px-3 py-2" style={{ backgroundColor: color(employee.id) }}>
          {employee.name || "Empleado"}: {(blocks.filter((block) => block.userId === employee.id).reduce((sum, block) => sum + block.endsAt - block.startsAt, 0) / 60).toLocaleString("es-ES", { maximumFractionDigits: 2 })} h previstas
        </p>)}
      </div>
    </>}
  </section>
}
