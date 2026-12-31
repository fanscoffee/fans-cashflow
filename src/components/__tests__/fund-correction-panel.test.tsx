import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import FundCorrectionPanel from "../fund-correction-panel"
import type { FundAdditionRecord, FundCorrectionPreview } from "@/lib/fund-corrections"

const addition: FundAdditionRecord = {
  id: "deposit", amount: 280, originalAmount: 280, revision: 0, description: "Aportación de tarde",
  createdAt: "2026-12-31T12:00:00Z", createdBy: { name: "Responsable", email: "manager@example.test" },
}
const preview: FundCorrectionPreview = {
  additionId: "deposit", revision: 0, previousAmount: 280, amount: 180, difference: -100,
  fund: 500, resultingFund: 400, openShift: { id: "open", date: "2026-12-31", shift: "tarde" },
}
const onSaved = vi.fn()
const onCancel = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("fetch", vi.fn(async (_url, init) => Response.json(init?.method ? { ...preview, revision: 1 } : preview)))
})
afterEach(() => vi.unstubAllGlobals())
function edit() {
  fireEvent.change(screen.getByLabelText("Importe correcto"), { target: { value: "180" } })
  fireEvent.change(screen.getByLabelText("Motivo de la corrección"), { target: { value: "Error de introducción" } })
}
function renderPanel() { render(<FundCorrectionPanel addition={addition} onSaved={onSaved} onCancel={onCancel} />) }

describe("fund correction review and confirmation", () => {
  it("does not fetch or write until the user requests a review", () => {
    renderPanel()
    edit()
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "Confirmar corrección" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar corrección" }))
    expect(onCancel).toHaveBeenCalledOnce()
  })
  it("requires a reason before previewing", () => {
    renderPanel()
    fireEvent.change(screen.getByLabelText("Importe correcto"), { target: { value: "180" } })
    fireEvent.submit(screen.getByRole("button", { name: "Revisar corrección" }).closest("form")!)
    expect(screen.getByRole("alert")).toHaveTextContent("motivo")
    expect(fetch).not.toHaveBeenCalled()
  })
  it("shows 280→180 and −100 with fund impact before making any mutation", async () => {
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    await screen.findByLabelText("Impacto de la corrección")
    expect(screen.getByLabelText("Impacto de la corrección")).toHaveTextContent("280.00 €")
    expect(screen.getByLabelText("Impacto de la corrección")).toHaveTextContent("180.00 €")
    expect(screen.getByLabelText("Impacto de la corrección")).toHaveTextContent("-100.00 €")
    expect(screen.getByLabelText("Impacto de la corrección")).toHaveTextContent("400.00 €")
    expect(screen.getByText(/cierres anteriores, ventas y gastos permanecen intactos/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith("/api/fund-additions/deposit?amount=180", { cache: "no-store" })
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
  })
  it("saves only after explicit confirmation with the reviewed revision, amount and fund", async () => {
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar corrección" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    const write = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PATCH")!
    expect(write[0]).toBe("/api/fund-additions/deposit")
    expect(JSON.parse(String(write[1]?.body))).toEqual({
      amount: 180, reason: "Error de introducción", expectedRevision: 0, expectedAmount: 280,
      expectedImpact: { openShiftId: "open", fund: 500 },
    })
  })
  it("invalidates the preview if amount or reason changes", async () => {
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    await screen.findByRole("button", { name: "Confirmar corrección" })
    fireEvent.change(screen.getByLabelText("Importe correcto"), { target: { value: "190" } })
    expect(screen.queryByRole("button", { name: "Confirmar corrección" })).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method)).toBe(false)
  })
  it("preserves input on a conflict and requires a fresh review rather than silently retrying", async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) => init?.method
      ? Response.json({ error: "El fondo o el turno ha cambiado" }, { status: 409 }) : Response.json(preview))
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar corrección" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("ha cambiado")
    expect(screen.getByLabelText("Importe correcto")).toHaveValue(180)
    expect(screen.getByLabelText("Motivo de la corrección")).toHaveValue("Error de introducción")
    expect(screen.getByRole("button", { name: "Revisar de nuevo" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Confirmar corrección" })).not.toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
  })
  it("explains pending application when no shift is open, including a visible negative fund", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...preview, openShift: null, fund: 50, resultingFund: -50 }))
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    await screen.findByText(/No hay turno abierto/)
    expect(screen.getByText(/El fondo quedará negativo/)).toBeInTheDocument()
  })
  it("disables confirmation and cancellation while the mutation is pending", async () => {
    let finish!: (response: Response) => void
    vi.mocked(fetch).mockImplementation(async (_url, init) => init?.method
      ? new Promise<Response>((resolve) => { finish = resolve }) : Response.json(preview))
    renderPanel(); edit()
    fireEvent.click(screen.getByRole("button", { name: "Revisar corrección" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar corrección" }))
    expect(screen.getByRole("button", { name: "Confirmar corrección" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Cancelar corrección" })).toBeDisabled()
    finish(Response.json({ ...preview, revision: 1 }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method)).toHaveLength(1)
  })
})
