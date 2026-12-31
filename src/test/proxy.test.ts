import { NextRequest } from "next/server"
import { expect, it, vi } from "vitest"
import proxy from "@/proxy"

vi.mock("@/lib/auth", () => ({
  auth: (handler: (request: NextRequest) => Response) => handler,
}))

function visit(path: string, role?: string) {
  const request = Object.assign(new NextRequest(new URL(path, "http://localhost")), {
    auth: role === undefined ? null : { user: { id: "user-1", role } },
  })
  return proxy(request, { params: Promise.resolve({}) })
}

it.each([
  "/admin", "/socio/inventario", "/empleado", "/gestoria/tickets", "/encargos", "/cupones", "/admin/gastos", "/socio/gastos",
  "/empleado/perfil", "/admin/equipo", "/socio/equipo", "/obrador/perfil",
])("redirects an anonymous visitor from %s to sign-in", async (path) => {
  const result = await visit(path)
  expect(result?.status).toBe(307)
  expect(result?.headers.get("location")).toBe("http://localhost/")
})

it.each([
  ["/", "ADMIN", "/admin"], ["/login", "SOCIO", "/socio"],
  ["/", "EMPLOYEE", "/empleado"], ["/login", "OBRADOR", "/encargos"],
])("redirects a signed-in visitor from %s to the %s landing page", async (path, role, target) => {
  const result = await visit(path, role)
  expect(result?.headers.get("location")).toBe(`http://localhost${target}`)
})

it.each([
  ["/admin/facturas", "EMPLOYEE", "/empleado"],
  ["/admin/gastos", "EMPLOYEE", "/empleado"],
  ["/socio/gastos", "EMPLEADO", "/empleado"],
  ["/socio/gastos", "BAKERY", "/encargos"],
  ["/gestoria", "BAKERY", "/encargos"],
  ["/admin/equipo", "EMPLOYEE", "/empleado"], ["/socio/equipo", "EMPLEADO", "/empleado"], ["/empleado/perfil", "BAKERY", "/encargos"],
  ["/obrador/perfil", "EMPLOYEE", "/empleado"], ["/obrador/perfil-extra", "BAKERY", "/encargos"],
  ["/empleado", "OBRADOR", "/encargos"], ["/socio/equipo", "OBRADOR", "/encargos"],
])("redirects %s to the allowed landing page for %s", async (path, role, target) => {
  const result = await visit(path, role)
  expect(result?.status).toBe(307)
  expect(result?.headers.get("location")).toBe(`http://localhost${target}`)
})

it.each([
  ["/login", undefined], ["/admin/pagos", "ADMIN"], ["/gestoria", "PARTNER"],
  ["/empleado/recepciones", "EMPLEADO"], ["/encargos", "BAKERY"], ["/cupones", "EMPLOYEE"],
  ["/admin/gastos", "ADMIN"], ["/socio/gastos", "SOCIO"],
  ["/empleado/perfil", "EMPLEADO"], ["/admin/equipo", "ADMIN"], ["/socio/equipo", "SOCIO"],
  ["/obrador/perfil", "BAKERY"], ["/obrador/perfil", "OBRADOR"],
])("allows the expected session to open %s", async (path, role) => {
  const result = await visit(path, role)
  expect(result?.headers.get("x-middleware-next")).toBe("1")
  expect(result?.headers.get("location")).toBeNull()
})
