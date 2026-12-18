import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { signIn } from "next-auth/react"
import { afterEach, expect, it, vi } from "vitest"
import { navigateWithReload } from "@/lib/browser-navigation"
import AuthLayout from "../(auth)/layout"
import LoginPage from "../page"

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }))
vi.mock("@/lib/browser-navigation", () => ({ navigateWithReload: vi.fn() }))

function submitCredentials() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@example.test" } })
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "password-for-test" } })
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }))
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it("shows the shared sign-in card and validates required credentials before submitting", async () => {
  render(<LoginPage />)
  expect(screen.getByRole("heading", { name: "Fans Cashflow" })).toBeInTheDocument()
  expect(screen.getByRole("img", { name: "Fans" })).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }))
  expect(await screen.findByText("Email no válido")).toBeInTheDocument()
  expect(screen.getByText("La contraseña debe tener al menos 6 caracteres")).toBeInTheDocument()
  expect(signIn).not.toHaveBeenCalled()
})

it.each([["SOCIO", "/socio"], ["EMPLOYEE", "/empleado"], ["UNKNOWN", "/empleado"]])("redirects %s once the new session is available", async (role, destination) => {
  vi.useFakeTimers()
  vi.mocked(signIn).mockResolvedValue({ ok: true, status: 200, url: null, error: undefined, code: undefined })
  const fetchSession = vi.fn()
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ user: { role } }))
  vi.stubGlobal("fetch", fetchSession)
  render(<LoginPage />)

  await act(async () => submitCredentials())
  expect(screen.getByRole("button", { name: "Entrando..." })).toBeDisabled()
  expect(navigateWithReload).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(200))

  expect(signIn).toHaveBeenCalledWith("credentials", { email: "ana@example.test", password: "password-for-test", redirect: false })
  expect(fetchSession.mock.calls).toEqual([["/api/auth/session"], ["/api/auth/session"]])
  expect(navigateWithReload).toHaveBeenCalledWith(destination)
})

it("reports invalid credentials without trying to load a session", async () => {
  vi.mocked(signIn).mockResolvedValue({ ok: false, status: 401, error: "CredentialsSignin", url: null, code: "credentials" })
  vi.stubGlobal("fetch", vi.fn())
  render(<LoginPage />)
  submitCredentials()
  expect(await screen.findByRole("alert")).toHaveTextContent("Email o contraseña incorrectos")
  expect(fetch).not.toHaveBeenCalled()
})

it("recovers from an unavailable credential service", async () => {
  vi.mocked(signIn).mockRejectedValue(new Error("Sin conexión"))
  render(<LoginPage />)
  submitCredentials()
  expect(await screen.findByRole("alert")).toHaveTextContent("Error al iniciar sesión")
  expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled()
})

it("stops retrying when the session never becomes available", async () => {
  vi.useFakeTimers()
  vi.mocked(signIn).mockResolvedValue({ ok: true, status: 200, url: null, error: undefined, code: undefined })
  const fetchSession = vi.fn(async () => Response.json({}))
  vi.stubGlobal("fetch", fetchSession)
  render(<LoginPage />)
  await act(async () => submitCredentials())
  await act(async () => vi.advanceTimersByTimeAsync(2000))

  expect(fetchSession).toHaveBeenCalledTimes(10)
  expect(screen.getByRole("alert")).toHaveTextContent("Error al cargar la sesión")
  expect(navigateWithReload).not.toHaveBeenCalled()
})

it("renders the login content inside the auth layout", async () => {
  render(<AuthLayout><LoginPage /></AuthLayout>)
  await waitFor(() => expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled())
})
