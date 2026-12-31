"use client"

import { useEffect, useState } from "react"
import { dateOnly, employeeCarryoverStartYear, employeeToday, type EmployeeProfilePayload } from "@/lib/employee-profile"
import EmployeeWeeklySchedule from "./employee-weekly-schedule"
import { employeeTeamLabels, type EmployeeTeam } from "@/lib/employee-team"

const tabs = [
  ["nominas", "Nóminas"], ["horarios", "Mi horario"],
  ["trabajo", "Días trabajados y festivos"], ["vacaciones", "Vacaciones"],
] as const
const displayDate = (value: string) => new Date(`${dateOnly(value)}T12:00:00Z`).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })
const daysText = (value: number) => value.toLocaleString("es-ES", { maximumFractionDigits: 2 })

export default function EmployeeProfilePanel({ userId, manage = false }: { userId: string; manage?: boolean }) {
  const today = employeeToday()
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [tab, setTab] = useState<string>("nominas")
  const [data, setData] = useState<EmployeeProfilePayload | null>(null)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [teams, setTeams] = useState<EmployeeTeam[]>([])
  const [day, setDay] = useState({ date: today, schedule: "", worked: false, holiday: false, holidayName: "", notes: "", expectedUpdatedAt: undefined as string | undefined })

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setData(null)
    setError("")
    void (async () => {
      try {
        const response = await fetch(`/api/empleados/${encodeURIComponent(userId)}?year=${year}`, { signal: controller.signal, cache: "no-store" })
        const result = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(result.error || "No se pudo cargar el perfil")
        setData(result)
        setTeams(result.teams ?? [])
        setDay((current) => {
          const date = Number(current.date.slice(0, 4)) === year ? current.date : `${year}-01-01`
          const existing = (result as EmployeeProfilePayload).days.find((record) => dateOnly(record.date) === date)
          return {
            date, schedule: existing?.schedule ?? "", worked: existing?.worked ?? false,
            holiday: existing?.holiday ?? false, holidayName: existing?.holidayName ?? "",
            notes: existing?.notes ?? "", expectedUpdatedAt: existing?.updatedAt,
          }
        })
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar el perfil")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [userId, year, revision])
  /* eslint-enable react-hooks/set-state-in-effect */

  async function save(values: object | FormData, method = "PATCH", path = `/api/empleados/${encodeURIComponent(userId)}`) {
    if (saving) return false
    setSaving(true)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(path, {
        method,
        ...(values instanceof FormData ? { body: values } : { body: JSON.stringify(values), headers: { "Content-Type": "application/json" } }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "No se pudo guardar")
      setSuccess(!(values instanceof FormData) && "action" in values && values.action === "TEAMS"
        ? "Equipos actualizados. Recarga la semana de cada calendario y actualiza la lista de empleados para ver la nueva plantilla. Los borradores no se publican automáticamente."
        : "Información del empleado actualizada")
      setRevision((value) => value + 1)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar")
      return false
    } finally { setSaving(false) }
  }

  function selectDay(value: string) {
    const existing = data?.days.find((record) => dateOnly(record.date) === value)
    setDay({
      date: value, schedule: existing?.schedule ?? "", worked: existing?.worked ?? false,
      holiday: existing?.holiday ?? false, holidayName: existing?.holidayName ?? "",
      notes: existing?.notes ?? "", expectedUpdatedAt: existing?.updatedAt,
    })
  }

  if (loading) return <p role="status" className="text-sm text-gray-500">Cargando perfil...</p>
  if (!data) return <div className="ui-panel space-y-3"><p role="alert">{error || "Perfil no disponible"}</p><button className="ui-button" onClick={() => setRevision((value) => value + 1)}>Reintentar</button></div>
  const balance = data.balance
  const workedDays = data.days.filter((record) => record.worked).length
  const workedHolidays = balance?.holidayEarned ?? 0
  const minYear = Math.min(Number(today.slice(0, 4)) - 5, Number(data.profile?.startDate.slice(0, 4) || today.slice(0, 4)), year)

  return <section className="space-y-5">
    {error && <p className="ui-notice ui-notice-error" role="alert">{error}</p>}
    {success && <p className="ui-notice ui-notice-success" role="status">{success}</p>}
    <div className="ui-panel space-y-3">
      <h2 className="text-xl font-semibold">{data.user.name || data.user.email}</h2>
      <p className="text-sm text-gray-600">{data.user.email}</p>
      <p className="text-sm">Entrada en la empresa: <strong>{data.profile ? displayDate(data.profile.startDate) : "Pendiente de configurar"}</strong></p>
      <label className="block text-sm">Año del perfil
        <select className="ml-2" value={year} disabled={saving} onChange={(event) => { setSuccess(""); setYear(Number(event.target.value)) }}>
          {Array.from({ length: Number(today.slice(0, 4)) + 2 - minYear }, (_, index) => minYear + index).map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      {manage && <form className="flex flex-wrap items-end gap-3 border-t pt-3" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void save({ action: "PROFILE", startDate: form.get("startDate"), expectedUpdatedAt: data.profile?.updatedAt })
      }}>
        <label className="text-sm">Fecha de entrada<input name="startDate" type="date" required defaultValue={data.profile?.startDate.slice(0, 10) ?? ""} /></label>
        <button disabled={saving} className="ui-button ui-button-primary">Guardar fecha de entrada</button>
      </form>}
      {manage && data.profile && <form className="space-y-3 border-t pt-3" aria-label="Equipos de planificación" onSubmit={(event) => {
        event.preventDefault()
        void save({ action: "TEAMS", teams, expectedUpdatedAt: data.profile!.updatedAt })
      }}>
        <fieldset disabled={saving} className="space-y-2">
          <legend className="font-medium">Equipos donde puede trabajar</legend>
          <div className="flex flex-wrap gap-4">
            {(["COFFEE_SHOP", "BAKERY"] as const).map((team) => <label key={team} className="text-sm">
              <input type="checkbox" checked={teams.includes(team)} onChange={(event) => setTeams((current) => event.target.checked ? [...current, team] : current.filter((value) => value !== team))} /> {employeeTeamLabels[team]}
            </label>)}
          </div>
          <p className="text-xs text-gray-600">Marca ambos para una persona compartida. Conserva una única cuenta, alta, nóminas y vacaciones; no cambia su rol ni sus permisos de acceso. Para quitar un equipo, retira primero sus turnos publicados desde hoy.</p>
        </fieldset>
        <button disabled={saving || !teams.length} className="ui-button ui-button-primary">Guardar equipos</button>
      </form>}
      {!manage && !!data.teams?.length && <p className="text-sm">Equipos de planificación: {data.teams.map((team) => employeeTeamLabels[team]).join(" y ")}</p>}
    </div>
    {!data.profile && <p role="status" className="ui-notice ui-notice-warning">Un administrador o socio debe registrar la fecha de entrada. Hasta entonces no se calculan vacaciones ni se publican registros laborales.</p>}
    {balance && <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["Acumuladas de años anteriores", balance.carryover],
          ["Vacaciones generadas", balance.vacationEarned], ["Descanso por festivos trabajados", balance.holidayEarned],
          ["Generadas hasta hoy", balance.earned], ["Disfrutadas", balance.taken], ["Programadas", balance.reserved],
          ["Disponibles devengadas (menos reservas)", balance.available], ["Previsión de días del año", balance.annual],
          ["Pendientes del año (previsión)", balance.annualRemaining],
        ].map(([label, value]) => <div key={label} className="ui-panel"><p className="text-xs text-gray-600">{label}</p><p className="mt-1 text-2xl font-semibold">{daysText(Number(value))} <span className="text-sm">días</span></p></div>)}
      </div>
      <p className="text-xs text-gray-600">Vacaciones ordinarias: 2,5 días naturales por mes de alta, prorrateados diariamente sobre los días reales de cada mes; máximo 30 nuevos días al año. Cada festivo realmente trabajado suma 1 día libre adicional, fuera de ese máximo. Desde {employeeCarryoverStartYear}, los días pendientes se acumulan para los años siguientes, sin caducidad automática: se descuentan los periodos ya disfrutados o reservados, sin duplicarlos. El total generado y disponible incluye las acumuladas; no se calculan saldos anteriores a {employeeCarryoverStartYear}. El saldo depende del histórico registrado de vacaciones y festivos. La previsión supone continuar de alta, sin anticipar festivos futuros.</p>
      {balance.carryover !== balance.carryoverAnnual && <p className="text-xs text-gray-600">Para el año futuro seleccionado, las acumuladas hasta hoy son provisionales. Previsión de acumuladas al comenzar {year}: {daysText(balance.carryoverAnnual)} días, incluyendo las vacaciones ordinarias aún por devengar de los años anteriores.</p>}
      {balance.available < 0 && <p role="status" className="ui-notice ui-notice-warning">Las vacaciones registradas superan los días generados hasta la fecha. Revisa las reservas y la previsión anual con el responsable.</p>}
    </>}
    <nav aria-label="Apartados del perfil" className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`ui-button ${tab === id ? "ui-button-primary" : ""}`}>{label}</button>)}
    </nav>
    {tab === "nominas" && <div className="ui-panel space-y-4">
      <h3 className="text-lg font-semibold">Mis nóminas</h3>
      <p className="text-xs text-gray-600">Documentos PDF privados. No se calculan salarios ni se ejecutan pagos desde aquí.</p>
      {manage && data.payrollAccess?.manage !== false && data.profile && <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        form.set("year", String(year))
        void save(form, "POST", `/api/empleados/${encodeURIComponent(userId)}/nominas`)
      }}>
        <label className="text-sm">Mes de la nómina<select name="month" defaultValue={Number(today.slice(5, 7))}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
        <label className="text-sm">Nómina PDF<input name="file" type="file" required accept="application/pdf,.pdf" /></label>
        <button disabled={saving} className="ui-button ui-button-primary">Publicar nómina</button>
      </form>}
      {data.payrollAccess?.read === false ? <p>La consulta de nóminas está reservada a los responsables de RRHH autorizados.</p> : data.payslips.length === 0 ? <p>No hay nóminas publicadas para este año.</p> : <ul className="divide-y">
        {data.payslips.map((payslip) => <li key={payslip.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <a className="font-medium text-blue-700 underline" href={`/api/empleados/nominas/${encodeURIComponent(payslip.id)}`}>Descargar {payslip.month}/{payslip.year} — {payslip.fileName}</a>
          {manage && data.payrollAccess?.manage !== false && <button className="ui-button ui-button-small" disabled={saving} onClick={() => {
            if (window.confirm("¿Retirar esta nómina? Dejará de estar disponible para el empleado; se conservará el histórico privado.")) void save({}, "DELETE", `/api/empleados/nominas/${encodeURIComponent(payslip.id)}`)
          }}>Retirar nómina</button>}
        </li>)}
      </ul>}
    </div>}
    {tab === "horarios" && <EmployeeWeeklySchedule key={userId} userId={userId} />}
    {tab === "trabajo" && <div className="ui-panel space-y-4">
      <h3 className="text-lg font-semibold">Días trabajados y festivos</h3>
      <p className="text-sm">{workedDays} días registrados como trabajados · {workedHolidays} festivos trabajados en {year}.</p>
      <p className="text-xs text-gray-600">El horario previsto no acredita asistencia. Los días trabajados y festivos los registra el responsable, independientemente de los turnos de caja.</p>
      <p className="text-xs text-gray-600">Para generar 1 día libre por un festivo, marca «Día festivo» y «Día realmente trabajado» y guarda la jornada. Marcar solo el festivo no suma descanso; corregir o desmarcar una jornada recalcula el saldo sin duplicarlo.</p>
      {manage && data.profile && <form className="space-y-3 rounded-md border p-3" onSubmit={(event) => { event.preventDefault(); void save({ action: "DAY", ...day }) }}>
        <h4 className="font-medium">Registrar horario y jornada</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Día<input type="date" required value={day.date} onChange={(event) => selectDay(event.target.value)} /></label>
          <label className="text-sm">Horario previsto<input placeholder="Ej.: 08:00–16:00 o descanso" maxLength={200} value={day.schedule} onChange={(event) => setDay({ ...day, schedule: event.target.value })} /></label>
          <label className="text-sm"><input type="checkbox" checked={day.worked} onChange={(event) => setDay({ ...day, worked: event.target.checked })} /> Día realmente trabajado</label>
          <label className="text-sm"><input type="checkbox" checked={day.holiday} onChange={(event) => setDay({ ...day, holiday: event.target.checked })} /> Día festivo</label>
          <label className="text-sm">Nombre del festivo<input maxLength={120} value={day.holidayName} onChange={(event) => setDay({ ...day, holidayName: event.target.value })} /></label>
          <label className="text-sm">Notas de la jornada<input maxLength={500} value={day.notes} onChange={(event) => setDay({ ...day, notes: event.target.value })} /></label>
        </div>
        <button disabled={saving} className="ui-button ui-button-primary">Guardar jornada</button>
        {day.holiday && !day.worked && <p className="text-sm text-amber-800">Este festivo no sumará descanso porque aún no está confirmado como trabajado.</p>}
      </form>}
      {data.days.length === 0 ? <p>No hay jornadas registradas para este año.</p> : <div className="overflow-x-auto">
        <table className="ui-table"><thead><tr><th>Fecha</th><th>Horario previsto</th><th>Trabajado</th><th>Festivo</th><th>Notas</th>{manage && <th>Acciones</th>}</tr></thead>
          <tbody>{data.days.map((record) => <tr key={record.id}>
            <td>{displayDate(record.date)}</td><td>{record.schedule || "Sin horario"}</td><td>{record.worked ? "Sí" : "No"}</td>
            <td>{record.holiday ? record.holidayName || "Festivo" : "—"}</td><td>{record.notes || "—"}</td>
            {manage && <td className="space-y-2"><button className="ui-button ui-button-small" disabled={saving} onClick={() => selectDay(dateOnly(record.date))}>Editar jornada {displayDate(record.date)}</button>
              {record.holiday && !record.worked && dateOnly(record.date) <= today && <button className="ui-button ui-button-small" disabled={saving} onClick={() => {
                if (window.confirm(`¿Confirmar que trabajó el festivo del ${displayDate(record.date)}? Sumará 1 día libre.`)) {
                  void save({ action: "DAY", date: dateOnly(record.date), schedule: record.schedule, worked: true, holiday: true, holidayName: record.holidayName, notes: record.notes, expectedUpdatedAt: record.updatedAt })
                }
              }}>Confirmar festivo trabajado (+1 día libre) {displayDate(record.date)}</button>}
            </td>}
          </tr>)}</tbody>
        </table>
      </div>}
    </div>}
    {tab === "vacaciones" && <div className="ui-panel space-y-4">
      <h3 className="text-lg font-semibold">Mis vacaciones</h3>
      <p className="text-xs text-gray-600">Los periodos los registra un administrador o socio; este apartado no admite solicitudes del empleado.</p>
      {manage && data.profile && <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        void save({ action: "VACATION", startsOn: values.get("startsOn"), endsOn: values.get("endsOn"), notes: values.get("notes") })
      }}>
        <label className="text-sm">Vacaciones desde<input name="startsOn" type="date" required /></label>
        <label className="text-sm">Vacaciones hasta<input name="endsOn" type="date" required /></label>
        <label className="text-sm">Notas de vacaciones<input name="notes" maxLength={500} /></label>
        <button disabled={saving} className="ui-button ui-button-primary">Registrar vacaciones</button>
      </form>}
      {data.vacations.length === 0 ? <p>No hay vacaciones registradas para este año.</p> : <ul className="divide-y">
        {data.vacations.map((period) => <li key={period.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span>{displayDate(period.startsOn)} — {displayDate(period.endsOn)} {period.notes && `· ${period.notes}`}</span>
          {manage && <button disabled={saving} className="ui-button ui-button-small" onClick={() => {
            if (window.confirm("¿Anular este periodo de vacaciones? Se recalculará el saldo y se conservará la auditoría.")) void save({ action: "CANCEL_VACATION", id: period.id })
          }}>Anular vacaciones</button>}
        </li>)}
      </ul>}
    </div>}
  </section>
}
