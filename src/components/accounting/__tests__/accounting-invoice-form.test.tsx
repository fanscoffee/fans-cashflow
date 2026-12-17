import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import AccountingInvoiceForm from "../accounting-invoice-form"
import { emptyAccountingInvoice } from "@/lib/accounting-invoices"
import { extractDocument } from "@/lib/document-ocr"

vi.mock("@/lib/document-ocr", () => ({ extractDocument: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderForm(initialValues = emptyAccountingInvoice()) {
  return render(
    <AccountingInvoiceForm
      initialValues={initialValues}
      onCancel={vi.fn()}
      onSubmit={vi.fn().mockResolvedValue(true)}
      saving={false}
    />
  )
}

describe("AccountingInvoiceForm", () => {
  it("calculates the VAT when a manual taxable base is entered", async () => {
    const user = userEvent.setup()
    renderForm()

    const base = screen.getByLabelText("Base 21%")
    await user.clear(base)
    await user.type(base, "100")

    expect(screen.getByLabelText("IVA 21%")).toHaveValue(21)
    expect(screen.getByLabelText("IVA 21%")).toHaveAttribute("readonly")
  })

  it("offers the accounting entity selector and defaults to Obrador", () => {
    renderForm()

    const entity = screen.getByLabelText("Entidad de la factura")
    expect(entity).toHaveValue("BAKERY")
    expect(screen.getByRole("option", { name: "Cafetería" })).toBeInTheDocument()
  })

  it("calculates the accounting totals from the tax breakdown and withholding", async () => {
    const user = userEvent.setup()
    renderForm()

    const base21 = screen.getByLabelText("Base 21%")
    await user.clear(base21)
    await user.type(base21, "100")

    const base10 = screen.getByLabelText("Base 10%")
    await user.clear(base10)
    await user.type(base10, "50")

    const withholding = screen.getByLabelText("IRPF")
    await user.clear(withholding)
    await user.type(withholding, "10")

    expect(screen.getByLabelText("Total base imponible")).toHaveValue(150)
    expect(screen.getByLabelText("Total cuota IVA")).toHaveValue(26)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(166)
    expect(screen.getByLabelText("Total base imponible")).toHaveAttribute("readonly")
    expect(screen.getByLabelText("Total cuota IVA")).toHaveAttribute("readonly")
    expect(screen.getByLabelText(/Total factura/)).toHaveAttribute("readonly")
  })

  it("adds, recalculates and removes optional VAT rows", async () => {
    const user = userEvent.setup()
    renderForm({ ...emptyAccountingInvoice(), base21: "100.00", vat21: "21.00" })
    const addVat = screen.getByRole("button", { name: /Añadir otro IVA/ })

    await user.click(addVat)
    await user.type(screen.getByLabelText("Otro IVA (%)"), "18")
    await user.type(screen.getByLabelText("Base imponible (€)"), "13.25")
    expect(screen.getByLabelText("Cuota IVA (€)")).toHaveValue(2.39)

    await user.click(addVat)
    await user.type(screen.getAllByLabelText("Otro IVA (%)")[1], "20")
    await user.type(screen.getAllByLabelText("Base imponible (€)")[1], "50")
    expect(screen.getAllByLabelText("Cuota IVA (€)")[1]).toHaveValue(10)
    expect(screen.getByLabelText("Total base imponible")).toHaveValue(163.25)
    expect(screen.getByLabelText("Total cuota IVA")).toHaveValue(33.39)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(196.64)

    await user.click(screen.getByRole("button", { name: "Quitar otro IVA 1" }))
    expect(screen.getByLabelText("Otro IVA (%)")).toHaveValue(20)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(181)
  })

  it("prefills identified VAT rates from OCR and recalculates a custom VAT when its rate changes", async () => {
    vi.mocked(extractDocument).mockResolvedValue([
      "Fecha de factura: 17/12/2026",
      "Base imponible % IVA Cuota IVA",
      "Descuento 18% 50,00 € 9,00 €",
      "IVA 21% sobre 100,00 € 21,00 €",
      "IVA 20% sobre 50,00 € 10,01 €",
      "Total factura 181,01 €",
    ].join("\n"))
    const user = userEvent.setup()
    const { container } = renderForm()

    await user.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, new File(["factura"], "factura.pdf", { type: "application/pdf" }))
    await screen.findByText("Documento leído")
    expect(screen.getByLabelText("IVA 21%")).toHaveValue(21)
    expect(screen.getByLabelText("Otro IVA (%)")).toHaveValue(20)
    expect(screen.getByLabelText("Base imponible (€)")).toHaveValue(50)
    expect(screen.getByLabelText("Cuota IVA (€)")).toHaveValue(10.01)

    const rate = screen.getByLabelText("Otro IVA (%)")
    await user.clear(rate)
    await user.type(rate, "18")
    expect(screen.getByLabelText("Cuota IVA (€)")).toHaveValue(9)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(180)
  })

  it("recalculates totals when an existing invoice is opened", () => {
    const initialValues = {
      ...emptyAccountingInvoice(),
      date: "2026-07-15",
      base21: "100.00",
      vat21: "21.00",
      totalBase: "999.00",
      totalVat: "999.00",
      invoiceTotal: "999.00",
      source: "OCR" as const,
    }
    renderForm(initialValues)

    expect(screen.getByLabelText("Total base imponible")).toHaveValue(100)
    expect(screen.getByLabelText("Total cuota IVA")).toHaveValue(21)
    expect(screen.getByLabelText(/Total factura/)).toHaveValue(121)
  })

  it("searches suppliers by name and fills the NIF when selected", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ suppliers: [{ id: "supplier-1", legalName: "Cafés Candelas, SLU", taxId: "B27013713" }] }),
    })
    vi.stubGlobal("fetch", fetchMock)
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole("combobox", { name: "Proveedor / acreedor (opcional)" }), "Candelas")

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const supplier = await screen.findByRole("option", { name: /Cafés Candelas, SLU.*B27013713/ })
    await user.click(supplier)

    expect(screen.getByRole("combobox", { name: "Proveedor / acreedor (opcional)" })).toHaveValue("Cafés Candelas, SLU")
    expect(screen.getByRole("combobox", { name: "NIF" })).toHaveValue("B27013713")
  })

  it("searches suppliers by NIF", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ suppliers: [{ id: "supplier-1", legalName: "Cafés Candelas, SLU", taxId: "B27013713" }] }),
    })
    vi.stubGlobal("fetch", fetchMock)
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole("combobox", { name: "NIF" }), "b270")

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(await screen.findByRole("option", { name: /Cafés Candelas, SLU.*B27013713/ })).toBeInTheDocument()
  })
})
