import { render, screen, within } from "@testing-library/react"
import { expect, it } from "vitest"
import AccountingCaptureDetails, { type AccountingCaptureDetailsData } from "../accounting-capture-details"

const capture: AccountingCaptureDetailsData = {
  date: "2026-11-30T00:00:00.000Z",
  createdAt: "2026-12-03T12:15:00.000Z",
  concept: "Compra de mercancía para cafetería",
  entity: "COFFEE_SHOP",
  documentType: "MERCHANDISE_PURCHASE",
  source: "OCR",
  paymentMethod: "TRANSFERENCIA BANCARIA",
  exemptBase: "20",
  base21: "100",
  vat21: "20.90",
  base10: "50",
  vat10: "5",
  base4: "25",
  vat4: "1",
  base2: "10",
  vat2: "0.20",
  otherVatTaxes: [{ percentage: 5.5, taxableBase: 30, taxAmount: 1.65 }],
  totalBase: "235",
  totalVat: "28.75",
  withholdingTax: "15",
  invoiceTotal: "248.75",
}

function valueFor(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling
}

it("shows the recorded invoice information and distinguishes invoice and capture dates", () => {
  render(<AccountingCaptureDetails capture={capture} />)
  expect(screen.getByRole("region", { name: "Detalles de la factura capturada" })).toBeInTheDocument()
  expect(valueFor("Fecha de factura")).toHaveTextContent("30/11/2026")
  expect(valueFor("Fecha de registro")).toHaveTextContent("3/12/2026")
  expect(valueFor("Entidad de la captura")).toHaveTextContent("Cafetería")
  expect(valueFor("Origen de los datos")).toHaveTextContent("Lectura OCR")
  expect(valueFor("Concepto")).toHaveTextContent(capture.concept!)
  expect(valueFor("Forma de pago (documento)")).toHaveTextContent(capture.paymentMethod!)
  expect(valueFor("Tipo de documento")).toHaveTextContent("Compra de mercancía")
})

it("shows exempt, standard and other VAT rates using saved amounts instead of recalculating the OCR", () => {
  render(<AccountingCaptureDetails capture={capture} />)
  const taxes = screen.getByRole("table", { name: "Desglose fiscal de la captura" })
  expect(within(taxes).getByRole("row", { name: "Exenta (0 %) 20.00 € 0.00 €" })).toBeInTheDocument()
  expect(within(taxes).getByRole("row", { name: "IVA 21 % 100.00 € 20.90 €" })).toBeInTheDocument()
  expect(within(taxes).getByRole("row", { name: "IVA 10 % 50.00 € 5.00 €" })).toBeInTheDocument()
  expect(within(taxes).getByRole("row", { name: "IVA 4 % 25.00 € 1.00 €" })).toBeInTheDocument()
  expect(within(taxes).getByRole("row", { name: "IVA 2 % 10.00 € 0.20 €" })).toBeInTheDocument()
  expect(within(taxes).getByRole("row", { name: "IVA 5,5 % 30.00 € 1.65 €" })).toBeInTheDocument()
  expect(valueFor("Retención IRPF (a descontar)")).toHaveTextContent("15.00 €")
  expect(valueFor("Base total guardada")).toHaveTextContent("235.00 €")
  expect(valueFor("IVA total guardado")).toHaveTextContent("28.75 €")
  expect(valueFor("Total de la factura guardado")).toHaveTextContent("248.75 €")
})

it("never substitutes a computed total for the total recorded in the capture", () => {
  render(<AccountingCaptureDetails capture={{ ...capture, invoiceTotal: "999.99", totalVat: "40.01" }} />)
  expect(valueFor("Total de la factura guardado")).toHaveTextContent("999.99 €")
  expect(valueFor("IVA total guardado")).toHaveTextContent("40.01 €")
})

it.each([
  { entity: "OBRADOR", documentType: "COMPRA_MERCANCIA", expectedEntity: "Obrador", expectedType: "Compra de mercancía" },
  { entity: "CAFETERIA", documentType: "GASTO", expectedEntity: "Cafetería", expectedType: "Gasto / servicio" },
])("understands stored aliases for $entity / $documentType without changing the capture", ({ entity, documentType, expectedEntity, expectedType }) => {
  const data = Object.freeze({ ...capture, entity, documentType, source: "MANUAL" })
  render(<AccountingCaptureDetails capture={data} />)
  expect(valueFor("Entidad de la captura")).toHaveTextContent(expectedEntity)
  expect(valueFor("Tipo de documento")).toHaveTextContent(expectedType)
  expect(valueFor("Origen de los datos")).toHaveTextContent("Introducción manual")
  expect(data.entity).toBe(entity)
})

it("handles an incomplete legacy response without inventing invoice dates, entity, tax data or zero totals", () => {
  render(<AccountingCaptureDetails capture={{ concept: " ", paymentMethod: "" }} />)
  expect(valueFor("Fecha de factura")).toHaveTextContent("No informada")
  expect(valueFor("Entidad de la captura")).toHaveTextContent("No informada")
  expect(valueFor("Tipo de documento")).toHaveTextContent("Pendiente de clasificar")
  expect(valueFor("Origen de los datos")).toHaveTextContent("No informado")
  expect(valueFor("Concepto")).toHaveTextContent("No informado")
  expect(valueFor("Total de la factura guardado")).toHaveTextContent("No informado")
  expect(screen.getByText("No hay desglose fiscal informado.")).toBeInTheDocument()
  expect(screen.queryByText(/NaN|Invalid Date|1970/)).not.toBeInTheDocument()
  expect(screen.queryByRole("table")).not.toBeInTheDocument()
})

it("distinguishes real zero totals from unknown values and omits unused rates", () => {
  render(<AccountingCaptureDetails capture={{
    exemptBase: 0, base21: 0, vat21: 0, totalBase: 0, totalVat: "0.00",
    withholdingTax: 0, invoiceTotal: 0, otherVatTaxes: [],
  }} />)
  expect(valueFor("Total de la factura guardado")).toHaveTextContent("0.00 €")
  expect(valueFor("IVA total guardado")).toHaveTextContent("0.00 €")
  expect(screen.queryByRole("table")).not.toBeInTheDocument()
})

it("renders invalid optional data safely and displays text without interpreting HTML", () => {
  render(<AccountingCaptureDetails capture={{
    date: "invalid", createdAt: "", source: "unknown", invoiceTotal: "invalid", concept: "<b>Concepto literal</b>",
    otherVatTaxes: { unexpected: true },
  }} />)
  expect(valueFor("Fecha de factura")).toHaveTextContent("No informada")
  expect(valueFor("Fecha de registro")).toHaveTextContent("No informada")
  expect(valueFor("Origen de los datos")).toHaveTextContent("No informado")
  expect(valueFor("Total de la factura guardado")).toHaveTextContent("No informado")
  expect(screen.getByText("<b>Concepto literal</b>")).toBeInTheDocument()
  expect(screen.queryByRole("button")).not.toBeInTheDocument()
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
})
