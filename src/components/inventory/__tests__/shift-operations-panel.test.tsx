import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ShiftOperationsPanel } from "../shift-operations-panel"

const flour = { id: "flour", code: "HAR-001", posDescription: "Harina", baseStockUnit: "kg", stockControl: "SI", recipe: null }
const sugar = { ...flour, id: "sugar", code: "AZ-001", posDescription: "Azúcar" }
const cake = {
  id: "cake", code: "TAR-001", posDescription: "Tarta", baseStockUnit: "ud", stockControl: "NO",
  recipe: { versions: [{ id: "v2", version: 2, tolerancePercentage: 5, components: [
    { componentProductId: flour.id, quantityPerUnit: "0.5", componentProduct: flour },
    { componentProductId: sugar.id, quantityPerUnit: "0.25", componentProduct: sugar },
  ] }] },
}
const reason = { id: "expired", code: "CAD", name: "Caducado" }
const data = {
  shift: { status: "abierto" }, products: [cake, flour, sugar], reasons: [reason],
  balances: [{ productId: flour.id, quantity: "10" }], productions: [], waste: [],
}
const operationsUrl = "/api/inventario/operaciones"

afterEach(() => vi.unstubAllGlobals())

it("calculates ingredient consumption, submits reviewed actual quantities, and reloads the shift", async () => {
  const user = userEvent.setup()
  const onChanged = vi.fn().mockResolvedValue(undefined)
  const fetchOperations = vi.fn()
    .mockResolvedValueOnce(Response.json(data))
    .mockResolvedValueOnce(Response.json({}, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ ...data, productions: [{ id: "production-1", product: cake, quantity: 4, status: "REVIEW_REQUIRED" }] }))
  vi.stubGlobal("fetch", fetchOperations)
  render(<ShiftOperationsPanel shiftId="shift-1" isOpen userRole="PARTNER" onChanged={onChanged} />)

  expect(fetchOperations).not.toHaveBeenCalled()
  await user.click(screen.getByRole("button", { name: /Producción y mermas/ }))
  await user.click(await screen.findByRole("button", { name: "+ Registrar producción" }))
  expect(screen.getByRole("button", { name: "Confirmar" })).toBeDisabled()
  await user.selectOptions(screen.getByLabelText("Producto"), cake.id)
  fireEvent.change(screen.getByLabelText(/Cantidad/), { target: { value: "4" } })
  expect(screen.getByText("Consumo por receta v2")).toBeInTheDocument()
  expect(screen.getByText(/HAR-001 · teórico 2.0000 kg · stock 10.0000/)).toBeInTheDocument()
  expect(screen.getByLabelText("Consumo real AZ-001")).toHaveAttribute("placeholder", "1.0000")
  fireEvent.change(screen.getByLabelText("Consumo real HAR-001"), { target: { value: "2.5" } })
  fireEvent.change(screen.getByLabelText(/Motivo del desvío/), { target: { value: "Merma de amasado" } })
  await user.click(screen.getByRole("checkbox", { name: /Autorizar stock negativo/ }))
  await user.click(screen.getByRole("button", { name: "Confirmar" }))

  expect(await screen.findByText(/TAR-001 · 4.0000 ud · REVIEW_REQUIRED/)).toBeInTheDocument()
  expect(fetchOperations).toHaveBeenNthCalledWith(2, "/api/inventario/produccion", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({
      shiftId: "shift-1", productId: cake.id, quantity: 4, deviationReason: "Merma de amasado",
      allowNegative: true, actualConsumptions: [
        { componentProductId: flour.id, quantity: 2.5 }, { componentProductId: sugar.id, quantity: 1 },
      ],
    }),
  }))
  expect(fetchOperations).toHaveBeenLastCalledWith(`${operationsUrl}?shiftId=shift-1`)
  expect(onChanged).toHaveBeenCalledOnce()
})

it("lets an employee record waste only for stock-controlled products and requires a reason", async () => {
  const user = userEvent.setup()
  const fetchOperations = vi.fn()
    .mockResolvedValueOnce(Response.json(data))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ ...data, waste: [{ id: "waste-1", product: flour, quantity: 0.75, status: "POSTED", reason }] }))
  vi.stubGlobal("fetch", fetchOperations)
  render(<ShiftOperationsPanel shiftId="shift-1" isOpen userRole="EMPLOYEE" />)

  await user.click(screen.getByRole("button", { name: /Producción y mermas/ }))
  await user.click(await screen.findByRole("button", { name: "+ Registrar merma" }))
  expect(screen.queryByRole("option", { name: /TAR-001/ })).not.toBeInTheDocument()
  expect(screen.queryByRole("checkbox", { name: /Autorizar stock negativo/ })).not.toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText("Producto"), flour.id)
  fireEvent.change(screen.getByLabelText(/Cantidad/), { target: { value: "0.75" } })
  const submit = screen.getByRole("button", { name: "Confirmar" })
  expect(submit).toBeDisabled()
  await user.selectOptions(screen.getByLabelText("Motivo"), reason.id)
  fireEvent.change(screen.getByLabelText("Observación"), { target: { value: "Envase abierto" } })
  await user.click(submit)

  expect(await screen.findByText(/HAR-001 · 0.7500 kg · Caducado · POSTED/)).toBeInTheDocument()
  expect(fetchOperations).toHaveBeenNthCalledWith(2, "/api/inventario/mermas", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ shiftId: "shift-1", productId: flour.id, reasonId: reason.id, quantity: 0.75, notes: "Envase abierto" }),
  }))
  expect(screen.queryByRole("button", { name: "Reversar" })).not.toBeInTheDocument()
})

it("requires a standalone justification, accepts a stock target of zero and keeps failed adjustments editable", async () => {
  const user = userEvent.setup()
  const fetchOperations = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...data, shift: null }))
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ ...data, shift: null, balances: [] }))
  vi.stubGlobal("fetch", fetchOperations)
  render(<ShiftOperationsPanel isOpen userRole="ADMIN" />)

  await user.click(screen.getByRole("button", { name: /Operaciones fuera de turno/ }))
  await user.click(await screen.findByRole("button", { name: "Ajustar existencia" }))
  await user.selectOptions(screen.getByLabelText("Producto"), flour.id)
  fireEvent.change(screen.getByLabelText(/Existencia objetivo/), { target: { value: "0" } })
  const submit = screen.getByRole("button", { name: "Confirmar" })
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText("Motivo del ajuste"), { target: { value: "Recuento físico" } })
  await user.click(submit)
  expect(await screen.findByText("No se pudo ajustar la existencia")).toBeInTheDocument()
  expect(screen.getByLabelText(/Existencia objetivo/)).toHaveValue(0)
  await user.click(submit)

  expect(await screen.findByRole("button", { name: "Ajustar existencia" })).toBeInTheDocument()
  expect(fetchOperations).toHaveBeenNthCalledWith(3, "/api/inventario/existencias/ajustes", expect.objectContaining({
    method: "POST", body: JSON.stringify({ productId: flour.id, targetQuantity: 0, reason: "Recuento físico" }),
  }))
  expect(fetchOperations).toHaveBeenLastCalledWith(operationsUrl)
})

it("accepts justified standalone production without a recipe and surfaces a rejected entry", async () => {
  const user = userEvent.setup()
  const fetchOperations = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...data, shift: null }))
    .mockResolvedValueOnce(Response.json({ error: "Falta autorización" }, { status: 409 }))
  vi.stubGlobal("fetch", fetchOperations)
  render(<ShiftOperationsPanel isOpen userRole="ADMIN" />)
  await user.click(screen.getByRole("button", { name: /Operaciones fuera de turno/ }))
  await user.click(await screen.findByRole("button", { name: "+ Registrar producción" }))
  await user.selectOptions(screen.getByLabelText("Producto"), flour.id)
  fireEvent.change(screen.getByLabelText(/Cantidad/), { target: { value: "2" } })
  fireEvent.change(screen.getByLabelText("Justificación por no tener receta"), { target: { value: "Producto nuevo" } })
  fireEvent.change(screen.getByLabelText("Motivo de carga fuera de turno"), { target: { value: "Regularización" } })
  await user.click(screen.getByRole("button", { name: "Confirmar" }))

  expect(await screen.findByText("Falta autorización")).toBeInTheDocument()
  expect(fetchOperations).toHaveBeenLastCalledWith("/api/inventario/produccion", expect.objectContaining({
    body: JSON.stringify({
      productId: flour.id, quantity: 2, exceptionReason: "Producto nuevo", allowNegative: false, standaloneReason: "Regularización",
    }),
  }))
  await user.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("heading", { name: "Nueva producción" })).not.toBeInTheDocument()
})

it("prevents new entries after review while allowing an administrator to approve and reverse existing ones", async () => {
  const user = userEvent.setup()
  const production = { id: "production-1", product: cake, quantity: 4, status: "REVIEW_REQUIRED" }
  const waste = { id: "waste-1", product: flour, quantity: 0.5, reason, status: "POSTED" }
  const reviewed = { ...data, shift: { status: "cerrado", operationalReview: { id: "review" } } }
  const approved = { ...production, status: "POSTED" }
  const fetchOperations = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...reviewed, productions: [production], waste: [waste] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ ...reviewed, productions: [approved], waste: [waste] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ ...reviewed, productions: [{ ...approved, status: "REVERSED" }], waste: [waste] }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ ...reviewed, productions: [{ ...approved, status: "REVERSED" }], waste: [{ ...waste, status: "REVERSED" }] }))
  vi.stubGlobal("fetch", fetchOperations)
  vi.stubGlobal("prompt", vi.fn().mockReturnValueOnce(" ").mockReturnValue("  Duplicado  "))
  render(<ShiftOperationsPanel shiftId="shift-1" isOpen userRole="ADMIN" />)

  const toggle = screen.getByRole("button", { name: /Producción y mermas/ })
  await user.click(toggle)
  expect(await screen.findByText(/El control operativo de este turno ya fue cerrado/)).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: /Registrar/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Aprobar" }))
  expect(await screen.findByText(/TAR-001 · 4.0000 ud · POSTED/)).toBeInTheDocument()
  await user.click(screen.getAllByRole("button", { name: "Reversar" })[0])
  expect(fetchOperations).toHaveBeenCalledTimes(3)
  await user.click(screen.getAllByRole("button", { name: "Reversar" })[0])
  expect(await screen.findByText(/TAR-001 · 4.0000 ud · REVERSED/)).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Reversar" }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Reversar" })).not.toBeInTheDocument())
  expect(fetchOperations).toHaveBeenNthCalledWith(2, "/api/inventario/produccion/production-1/aprobar", expect.objectContaining({ method: "POST", body: undefined }))
  expect(fetchOperations).toHaveBeenNthCalledWith(4, "/api/inventario/produccion/production-1/reversar", expect.objectContaining({ method: "POST", body: JSON.stringify({ reason: "Duplicado" }) }))
  expect(fetchOperations).toHaveBeenNthCalledWith(6, "/api/inventario/mermas/waste-1/reversar", expect.objectContaining({ method: "POST", body: JSON.stringify({ reason: "Duplicado" }) }))
  await user.click(toggle)
  await user.click(toggle)
  expect(fetchOperations).toHaveBeenCalledTimes(7)
})
