import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import CatalogManager from "../catalog-manager"

const catalogUrl = "/api/inventario/catalogos"
const family = { id: "family-1", type: "FAMILIA", value: "Pan", codePrefix: "PAN", description: "Panadería", active: true }

afterEach(() => vi.unstubAllGlobals())

it("validates the family name and prefix, then refreshes the selected catalog after creation", async () => {
  const user = userEvent.setup()
  const createdFamily = { ...family, id: "family-2", value: "Harinas", codePrefix: "HAR" }
  const fetchCatalog = vi.fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([family]))
    .mockResolvedValueOnce(Response.json(createdFamily, { status: 201 }))
    .mockResolvedValueOnce(Response.json([family, createdFamily]))
  vi.stubGlobal("fetch", fetchCatalog)

  render(<CatalogManager />)
  expect(await screen.findByText("No hay valores en este catálogo.")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Familia" }))
  expect(await screen.findByRole("cell", { name: "PAN" })).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "+ Añadir valor" }))
  const save = screen.getByRole("button", { name: "Guardar" })
  await user.click(save)
  expect(screen.getByText("El valor es obligatorio")).toBeInTheDocument()
  fireEvent.change(screen.getByPlaceholderText("Valor (ej: NuevoTipo)"), { target: { value: " Harinas " } })
  await user.click(save)
  expect(screen.getByText("El prefijo de familia debe tener 3 letras mayúsculas")).toBeInTheDocument()
  expect(fetchCatalog).toHaveBeenCalledTimes(2)

  fireEvent.change(screen.getByPlaceholderText("Prefijo (HAR)"), { target: { value: "har" } })
  fireEvent.change(screen.getByPlaceholderText("Descripción (opcional)"), { target: { value: " Para obrador " } })
  await user.click(save)
  expect(await screen.findByRole("cell", { name: "HAR" })).toBeInTheDocument()
  expect(fetchCatalog).toHaveBeenNthCalledWith(3, catalogUrl, expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ type: "FAMILIA", value: "Harinas", description: "Para obrador", codePrefix: "HAR" }),
  }))
  expect(fetchCatalog).toHaveBeenLastCalledWith(`${catalogUrl}?type=FAMILIA`)
  expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument()
})

it("keeps a catalog entry on cancellation and supports deactivation, reactivation and permanent deletion", async () => {
  const user = userEvent.setup()
  const item = { ...family, id: "type-1", type: "TIPO_ARTICULO", value: "Materia prima", codePrefix: null, description: null }
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
  const fetchCatalog = vi.fn()
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([{ ...item, active: false }]))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([]))
  vi.stubGlobal("confirm", confirm)
  vi.stubGlobal("fetch", fetchCatalog)

  render(<CatalogManager />)
  const row = await screen.findByRole("row", { name: /Materia prima/ })
  await user.click(within(row).getByRole("button", { name: "Eliminar" }))
  expect(fetchCatalog).toHaveBeenCalledTimes(1)
  await user.click(within(row).getByRole("button", { name: "Desactivar" }))
  await user.click(await screen.findByRole("button", { name: "Reactivar" }))
  await user.click(within(await screen.findByRole("row", { name: /Materia prima/ })).getByRole("button", { name: "Eliminar" }))

  expect(await screen.findByText('"Materia prima" eliminado del catálogo "Tipo de artículo"')).toBeInTheDocument()
  expect(await screen.findByText("No hay valores en este catálogo.")).toBeInTheDocument()
  expect(fetchCatalog).toHaveBeenNthCalledWith(2, `${catalogUrl}/type-1`, { method: "DELETE" })
  expect(fetchCatalog).toHaveBeenNthCalledWith(4, `${catalogUrl}/type-1`, expect.objectContaining({
    method: "PATCH",
    body: JSON.stringify({ active: true }),
  }))
  expect(fetchCatalog).toHaveBeenNthCalledWith(6, `${catalogUrl}/type-1?permanent=true`, { method: "DELETE" })
})

it("keeps the form open after a duplicate and clears it when switching catalog", async () => {
  const user = userEvent.setup()
  const fetchCatalog = vi.fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ error: "El valor ya existe" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json([]))
  vi.stubGlobal("fetch", fetchCatalog)

  render(<CatalogManager />)
  await screen.findByText("No hay valores en este catálogo.")
  await user.click(screen.getByRole("button", { name: "+ Añadir valor" }))
  const input = screen.getByPlaceholderText("Valor (ej: NuevoTipo)")
  fireEvent.change(input, { target: { value: "Materia prima" } })
  await user.click(screen.getByRole("button", { name: "Guardar" }))
  expect(await screen.findByText("El valor ya existe")).toBeInTheDocument()
  expect(input).toHaveValue("Materia prima")
  expect(fetchCatalog).toHaveBeenNthCalledWith(2, catalogUrl, expect.objectContaining({
    body: JSON.stringify({ type: "TIPO_ARTICULO", value: "Materia prima", description: null }),
  }))

  await user.click(screen.getByRole("button", { name: "Sección" }))
  expect(await screen.findByText("No hay valores en este catálogo.")).toBeInTheDocument()
  expect(screen.queryByText("El valor ya existe")).not.toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument()
})

it("reports a failed catalog load", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Sin conexión")))
  render(<CatalogManager />)
  expect(await screen.findByText("Error al cargar los catálogos")).toBeInTheDocument()
})
