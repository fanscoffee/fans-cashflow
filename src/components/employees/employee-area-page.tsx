"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import AppHeader from "@/components/app-header"
import { useAutoLogout } from "@/hooks/useAutoLogout"
import { canManageEmployees } from "@/lib/employee-profile"
import { employeeTeamLabels, hasEmployeeProfile, type EmployeeTeam } from "@/lib/employee-team"
import EmployeeProfilePanel from "./employee-profile-panel"
import EmployeeWeeklySchedule from "./employee-weekly-schedule"

function ManagedTeam({ team, view }: { team: EmployeeTeam; view: "calendar" | "profile" }) {
  const [employees, setEmployees] = useState<{ id: string; name: string | null; email: string }[]>([])
  const [selectedId, setSelectedId] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const response = await fetch(team === "COFFEE_SHOP" ? "/api/empleados" : "/api/empleados?team=BAKERY", { signal: controller.signal, cache: "no-store" })
        const result = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(result.error || "No se pudo cargar el equipo")
        setEmployees(result.employees)
        setSelectedId((id) => result.employees.some((employee: { id: string }) => employee.id === id) ? id : result.employees[0]?.id || "")
        setError("")
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar el equipo")
      } finally { if (!controller.signal.aborted) setLoading(false) }
    })()
    return () => controller.abort()
  }, [team, revision])

  return <>
    <div hidden={view !== "calendar"}><EmployeeWeeklySchedule manage team={team} /></div>
    {error && <div role="alert" className="ui-notice ui-notice-error">{error}<button onClick={() => setRevision((value) => value + 1)} className="ui-button ml-3">Reintentar equipo</button></div>}
    {view === "profile" && <>
      <button type="button" className="ui-button" onClick={() => setRevision((value) => value + 1)}>Actualizar lista de empleados</button>
      {loading ? <p>Cargando equipo...</p> : employees.length ? <label className="block text-sm">Empleado<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="ml-3">{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name || employee.email}</option>)}</select></label> : !error && <p>No hay empleados activos.</p>}
      {selectedId && <EmployeeProfilePanel key={selectedId} userId={selectedId} manage />}
    </>}
  </>
}

export default function EmployeeAreaPage({ manage = false }: { manage?: boolean }) {
  const { data: session, status } = useSession()
  const allowed = manage ? canManageEmployees(session?.user?.role) : hasEmployeeProfile(session?.user?.role)
  const [team, setTeam] = useState<EmployeeTeam>("COFFEE_SHOP")
  const [openedTeams, setOpenedTeams] = useState<EmployeeTeam[]>(["COFFEE_SHOP"])
  const [view, setView] = useState<"calendar" | "profile">("calendar")
  useAutoLogout(!manage && allowed)
  if (status === "loading") return <p>Cargando...</p>
  return <div className="min-h-dvh">
    <AppHeader title="Fans Cashflow" subtitle={manage ? "Equipo — gestión laboral" : "Perfil"} />
    <main className="app-container app-content">
      {!allowed ? <p role="alert" className="ui-notice ui-notice-error">No tienes acceso a este apartado.</p> : <>
        <h1 className="text-2xl font-semibold">{manage ? "Equipo" : "Mi perfil"}</h1>
        {manage && <>
          <p className="text-sm text-gray-600">Gestiona fechas de entrada, nóminas privadas, cuadrantes, trabajo realizado y vacaciones. Cada empleado solo puede consultar su propio perfil.</p>
          <nav aria-label="Equipo de trabajo" className="flex flex-wrap gap-2">
            {(["COFFEE_SHOP", "BAKERY"] as const).map((value) => <button key={value} className="ui-button" aria-pressed={team === value} onClick={() => {
              setTeam(value); setOpenedTeams((teams) => teams.includes(value) ? teams : [...teams, value])
            }}>{employeeTeamLabels[value]}</button>)}
          </nav>
          <h2 className="text-lg font-semibold">Equipo de {employeeTeamLabels[team]}</h2>
          <nav aria-label="Gestión del equipo" className="flex flex-wrap gap-2">
            <button className="ui-button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>Calendario semanal</button>
            <button className="ui-button" aria-pressed={view === "profile"} onClick={() => setView("profile")}>Perfiles y nóminas</button>
          </nav>
          {openedTeams.map((value) => <div key={value} hidden={team !== value}><ManagedTeam team={value} view={team === value ? view : "calendar"} /></div>)}
        </>}
        {!manage && session?.user?.id && <EmployeeProfilePanel key={session.user.id} userId={session.user.id} />}
      </>}
    </main>
  </div>
}
