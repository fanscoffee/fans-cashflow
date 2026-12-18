import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { Shift } from "@/types/shift"

vi.mock("tesseract.js", () => ({
  createWorker: vi.fn(),
  PSM: { SINGLE_BLOCK: 6, SINGLE_COLUMN: 4, SPARSE_TEXT: 11 },
}))

import ShiftCloseModal from "../shift-close-modal"
import { createWorker } from "tesseract.js"

const shift: Shift = {
  id: "shift-1",
  date: "2026-08-27T00:00:00.000Z",
  shift: "mañana",
  status: "ABIERTO",
  cash: 100,
  caixaBankAmount: 50,
  santanderAmount: 25,
  cashExpense: 0,
  openingFund: 100,
  closingFund: 100,
  expenses: [],
  createdAt: "2026-08-27T08:00:00.000Z",
}

describe("ShiftCloseModal", () => {
  it("removes TPV and cash drawer fields while keeping the other sections", () => {
    render(
      <ShiftCloseModal
        shift={shift}
        requirePhoto={false}
        onCancel={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        saving={false}
      />,
    )

    expect(screen.queryByText("TPV")).not.toBeInTheDocument()
    expect(screen.queryByText("Cajón de efectivo")).not.toBeInTheDocument()
    expect(screen.getByText("Resumen de ventas")).toBeInTheDocument()
    expect(screen.getByText("Impuestos")).toBeInTheDocument()
    expect(screen.getByText("Control de importes actuales")).toBeInTheDocument()
  })

  it("allows closing without entering ticket information", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(true)
    vi.spyOn(window, "confirm").mockReturnValue(true)

    render(
      <ShiftCloseModal
        shift={shift}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
        saving={false}
      />,
    )

    const quickClose = screen.getByRole("button", { name: "Cerrar turno sin información" })
    expect(quickClose).toBeDisabled()
    await user.click(screen.getByRole("checkbox", { name: "Producción revisada" }))
    await user.click(screen.getByRole("checkbox", { name: "Mermas revisadas" }))
    await user.click(quickClose)

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      noInformation: true,
      productionReviewed: true,
      wasteReviewed: true,
    }))
  })

  it("shows server errors inside the close modal", () => {
    render(
      <ShiftCloseModal
        shift={shift}
        requirePhoto={false}
        submitError="La fecha y hora del ticket no son válidas"
        onCancel={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        saving={false}
      />,
    )

    expect(screen.getByRole("alert")).toHaveTextContent("La fecha y hora del ticket no son válidas")
  })

  it("uses local OCR assets when reading a closing ticket", async () => {
    const user = userEvent.setup()
    const worker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockResolvedValue({ data: { text: "Número de cierre de caja 1692" } }),
      terminate: vi.fn().mockResolvedValue(undefined),
    }
    vi.mocked(createWorker, { partial: true }).mockResolvedValue(worker)

    render(
      <ShiftCloseModal
        shift={shift}
        onCancel={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        saving={false}
      />,
    )

    const file = new File(["image"], "cierre.jpeg", { type: "image/jpeg" })
    const fileInputs = document.querySelectorAll<HTMLInputElement>("input[type='file']")
    await user.upload(fileInputs[1], file)

    await screen.findByText("Lectura completada. Revisa todos los campos antes de confirmar.")
    expect(createWorker).toHaveBeenCalledWith("spa", 1, expect.objectContaining({
      workerPath: "/tesseract/worker.min.js",
      corePath: "/tesseract/tesseract-core-lstm.wasm.js",
      langPath: "/tesseract/lang",
      workerBlobURL: false,
      gzip: true,
    }))
  })

  it("keeps shift cash independent from ticket cash during OCR and manual edits", async () => {
    const user = userEvent.setup()
    const ticketText = `
      Resumen de ventas
      Ventas brutas €1.178,45
      Reembolsos €0,00
      Descuentos €0,00
      Ventas netas €1.178,45
      Efectivo €420,00
      Por tarjeta €758,45
      Impuestos
      Iva Pan, 4% base imp €28,08
      Iva Pan, 4% cuota €1,12
      IVA, 10% base Imp €1.044,80
      IVA, 10% cuota €104,45
    `
    const worker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockResolvedValue({ data: { text: ticketText } }),
      terminate: vi.fn().mockResolvedValue(undefined),
    }
    vi.mocked(createWorker, { partial: true }).mockResolvedValue(worker)

    render(
      <ShiftCloseModal
        shift={shift}
        onCancel={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        saving={false}
      />,
    )

    const shiftCash = screen.getByLabelText(/Efectivo del turno/)
    await user.clear(shiftCash)
    await user.type(shiftCash, "137.50")

    const file = new File(["image"], "cierre.jpeg", { type: "image/jpeg" })
    const fileInputs = document.querySelectorAll<HTMLInputElement>("input[type='file']")
    await user.upload(fileInputs[1], file)

    await screen.findByText("Lectura completada. Revisa todos los campos antes de confirmar.")
    const ticketCash = screen.getByLabelText(/Efectivo ticket/)
    expect(ticketCash).toHaveValue(420)
    expect(shiftCash).toHaveValue(137.5)

    await user.clear(ticketCash)
    await user.type(ticketCash, "425")
    expect(ticketCash).toHaveValue(425)
    expect(shiftCash).toHaveValue(137.5)
  })

  it("reports an unreadable camera image and releases the OCR worker", async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const worker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockRejectedValue(new Error("Imagen ilegible")),
      terminate: vi.fn().mockResolvedValue(undefined),
    }
    vi.mocked(createWorker, { partial: true }).mockResolvedValue(worker)
    const { container } = render(<ShiftCloseModal shift={shift} onCancel={onCancel} onSubmit={vi.fn()} saving={false} />)

    await user.upload(container.querySelector<HTMLInputElement>('input[capture="environment"]')!, new File(["photo"], "ticket.jpg", { type: "image/jpeg" }))
    expect(await screen.findByText(/No se pudo leer la imagen/)).toBeInTheDocument()
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(screen.getByRole("button", { name: "Confirmar y cerrar turno" })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it("requires a note for the corrected amounts of a reopened shift before confirming the ticket", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(true)
    render(<ShiftCloseModal
      shift={shift}
      initialClose={{
        id: "close-1", shiftId: shift.id, cashCloseNumber: "1682",
        openingDateTime: "2026-08-27T08:00:00Z", closingDateTime: "2026-08-27T12:00:00Z", confirmedAt: "2026-08-27T12:05:00Z",
        grossSales: 175, refunds: 0, discounts: 0, netSales: 175, cashSales: 100, cardSales: 75,
        breadVat4Base: 0, breadVat4Amount: 0, vat10Base: 159.09, vat10Amount: 15.91, varianceNote: null,
      }}
      requirePhoto={false}
      onCancel={vi.fn()}
      onSubmit={onSubmit}
      saving={false}
    />)
    expect(screen.getByLabelText(/^Número de cierre/)).toHaveValue("1682")
    const submit = screen.getByRole("button", { name: "Confirmar y cerrar turno" })
    expect(submit).toBeDisabled()
    await user.click(screen.getByRole("checkbox", { name: "Producción revisada" }))
    await user.click(screen.getByRole("checkbox", { name: "Mermas revisadas" }))
    expect(submit).toBeEnabled()
    const changes = {
      "Número de cierre *": "1683", "Cierre ticket *": "2026-08-27T14:15", "Ventas brutas *": "187",
      "Descuentos *": "2", "Ventas netas *": "185", "Por tarjeta ticket *": "85",
      "IVA 10% — base *": "168.18", "IVA 10% — cuota *": "16.82", "Caixa *": "55", "Santander *": "25",
    }
    for (const [label, value] of Object.entries(changes)) {
      fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
    }
    expect(screen.getByText("Efectivo: 0.00 € · Tarjeta: -5.00 €")).toBeInTheDocument()
    expect(submit).toBeDisabled()
    expect(onSubmit).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText("Observación obligatoria"), "Pendiente de abono de tarjeta")
    await user.click(submit)
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      cashCloseNumber: "1683", closingDateTime: "2026-08-27T14:15", grossSales: "187", discounts: "2", netSales: "185",
      cardSales: "85", vat10Base: "168.18", vat10Amount: "16.82", cash: "100", caixaBankAmount: "55", santanderAmount: "25",
      productionReviewed: true, wasteReviewed: true, varianceNote: "Pendiente de abono de tarjeta",
    }))
  })
})
