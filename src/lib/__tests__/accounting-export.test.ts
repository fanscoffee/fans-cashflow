import { describe, expect, it } from "vitest"
import { unzipSync, strFromU8 } from "fflate"
import { readSheet } from "read-excel-file/node"
import { buildCapturedAccountingRows, buildAccountingRows, buildAccountingWorkbook, type AccountingInvoiceSource } from "../accounting-export"

const invoice = {
  series: "",
  number: "F-100",
  issueDate: new Date("2026-07-15T00:00:00.000Z"),
  documentType: "COMPRA_MERCANCIA",
  workflowStatus: "CONFORMADA",
  paymentMethod: null,
  entity: "BAKERY",
  issuerLegalName: "Proveedor SA",
  issuerTaxId: "B12345678",
  netTotal: 100,
  totalVat: 21,
  withholdingTotal: 0,
  totalAmount: 121,
  supplier: { legalName: "Proveedor SA", taxId: "B12345678" },
  creditor: { name: "Proveedor SA", taxId: "B12345678", type: "PROVEEDOR_MERCANCIA" },
  taxes: [{ type: "IVA", percentage: 21, taxableBase: 100, taxAmount: 21 }],
  applications: [{ payment: { paymentMethod: { type: "TRANSFERENCIA" } } }],
}

describe("accounting-export", () => {
  it("maps invoices, expenses and legacy shift expenses to the accounting layout", () => {
    const rows = buildAccountingRows({
      invoices: [invoice],
      expenses: [{
        accrualDate: new Date("2026-07-16T00:00:00.000Z"),
        concept: "Luz",
        amount: 50,
        receipt: "RECIBO",
        category: { name: "Suministros" },
        creditor: { name: "Compañía", taxId: "A12345678", type: "SERVICIOS" },
        applications: [],
      }],
      expensesLegacy: [{ amount: 12.5, supplier: "Compra antigua", shift: { date: new Date("2026-07-17T00:00:00.000Z"), shift: "mañana" } }],
    })

    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ number: 1, invoiceNumber: "F-100", base21: 100, vat21: 21, invoiceTotal: 121, paymentMethod: "BANCO", origin: "FACTURA OPERATIVA" })
    expect(rows[1]).toMatchObject({ number: 2, concept: "SUMINISTROS", exemptBase: 50, invoiceTotal: 50 })
    expect(rows[2]).toMatchObject({ number: 3, concept: "GASTO TURNO LEGACY", exemptBase: 12.5, paymentMethod: "EFECTIVO" })
  })

  it("creates the expected worksheet, headers and totals", async () => {
    const rows = buildAccountingRows({ invoices: [invoice], expenses: [], expensesLegacy: [] })
    rows[0].invoiceNumber = "000123"
    rows[0].supplier = "A&B <Proveedor>"
    rows[0].concept = "=1+1"
    const buffer = await buildAccountingWorkbook([...rows, { ...rows[0], number: 2, voided: true }])
    const [header, first, , totals] = await readSheet(buffer, "Gastos y Compras Fans")

    expect(header).toEqual([
      "Nº", "Fecha", "Factura Nº", "Proveedor / Acreedor", "NIF", "ENTIDAD", "Concepto",
      "BASE EXENTA", "Base Imponible 21%", "21% IVA", "Base Imponible 10%", "10% IVA",
      "Base Imponible 4%", "4% IVA", "Base Imponible 2%", "2% IVA", "TOTAL BASE IMPONIBLE",
      "TOTAL CUOTA IVA", "IRPF", "TOTAL FACTURA", "FORMA PAGO", "ORIGEN",
    ])
    expect(first.slice(0, 7)).toEqual([1, invoice.issueDate, "000123", "A&B <Proveedor>", "B12345678", "Obrador", "=1+1"])
    expect(totals[0]).toBe("TOTAL")
    expect(totals[8]).toBe(100)
    expect(totals[19]).toBe(121)

    const files = unzipSync(buffer)
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"])
    const styles = strFromU8(files["xl/styles.xml"])
    expect(sheet).toMatch(/<pane\b[^>]*\bySplit="1"[^>]*\bstate="frozen"/)
    expect(sheet).toContain('<autoFilter ref="A1:V3"/>')
    expect(sheet).toContain('fitToPage="1"')
    expect(sheet).toMatch(/<pageSetup\b[^>]*\borientation="landscape"[^>]*\bfitToWidth="1"/)
    expect(sheet).not.toContain("<f>")
    expect(styles).toContain('formatCode="dd/mm/yyyy"')
    expect(styles).toContain('formatCode="#,##0.00"')
  })

  it("includes custom VAT in the worksheet for standalone accounting captures", async () => {
    const rows = buildCapturedAccountingRows([{
      date: new Date("2026-07-15T00:00:00.000Z"),
      invoiceNumber: "CAP-1",
      supplierOrCreditor: "Proveedor independiente",
      taxId: "B12345678",
      concept: "SERVICIO",
      exemptBase: 0,
      base21: 100,
      vat21: 21,
      base10: 0,
      vat10: 0,
      base4: 0,
      vat4: 0,
      base2: 0,
      vat2: 0,
      otherVatTaxes: [{ percentage: 20, taxableBase: 50, taxAmount: 10 }],
      totalBase: 150,
      totalVat: 31,
      withholdingTax: 0,
      invoiceTotal: 181,
      paymentMethod: "BANCO",
      entity: "COFFEE_SHOP",
    }])
    expect(rows[0]).toMatchObject({ number: 1, invoiceNumber: "CAP-1", supplier: "Proveedor independiente", entity: "COFFEE_SHOP", base21: 100, vat21: 21, invoiceTotal: 181, origin: "CAPTURA GESTORÍA SIN VÍNCULO" })
    const [header, first, totals] = await readSheet(await buildAccountingWorkbook(rows), "Gastos y Compras Fans")
    expect(header[22]).toBe("OTROS TIPOS DE IVA")
    expect(first[22]).toBe("20%: base 50,00 €, cuota 10,00 €")
    expect(totals.slice(16, 20)).toEqual([150, 31, 0, 181])
  })

  it("marks an operational row as combined when it has a Gestoría capture", () => {
    const rows = buildAccountingRows({
      invoices: [{ ...invoice, accountingInvoice: { id: "capture-1" } }],
      expenses: [],
      expensesLegacy: [],
    })

    expect(rows).toHaveLength(1)
    expect(rows[0].origin).toBe("FACTURA OPERATIVA + GESTORÍA")
  })

  it("keeps voided operational invoices out of accounting totals", () => {
    const rows = buildAccountingRows({
      invoices: [{ ...invoice, workflowStatus: "VOID" }],
      expenses: [],
      expensesLegacy: [],
    })

    expect(rows[0]).toMatchObject({ voided: true, concept: "ANULADA" })
  })

  it("exports each VAT rate, withholding and mixed payment methods for operational invoices", async () => {
    const mixedInvoice = {
      ...invoice,
      series: "A", number: "100", documentType: "GASTO", entity: "COFFEE_SHOP",
      supplier: { legalName: "", taxId: "" },
      issuerLegalName: "Servicios Alba", issuerTaxId: "A99999999",
      creditor: { name: "Servicios Alba", taxId: "A99999999", type: "SERVICES" },
      applications: ["BANK_TRANSFER", "CASH", "CASH"].map((type) => ({ payment: { paymentMethod: { type } } })),
      netTotal: 295, totalVat: 38, totalAmount: 323.20,
      taxes: [
        ...invoice.taxes,
        { type: "IVA", percentage: 10, taxableBase: 40, taxAmount: 4 },
        { type: "IVA", percentage: 4, taxableBase: 25, taxAmount: 1 },
        { type: "IVA", percentage: 2, taxableBase: 50, taxAmount: 1 },
        { type: "IVA", percentage: 0, taxableBase: 20, taxAmount: 0 },
        { type: "IVA", percentage: 18, taxableBase: 50, taxAmount: 9 },
        { type: "IVA", percentage: 20, taxableBase: 10, taxAmount: 2 },
        { type: "IRPF", percentage: 15, taxableBase: 100, taxAmount: 15 },
        { type: "RECARGO_EQUIVALENCIA", percentage: 5.2, taxableBase: 100, taxAmount: 5.2 },
      ],
    }
    const rows = buildAccountingRows({ invoices: [mixedInvoice, invoice], expenses: [], expensesLegacy: [] })
    expect(rows.map((row) => row.invoiceNumber)).toEqual(["F-100", "A/100"])
    expect(rows[1]).toMatchObject({
      supplier: "Servicios Alba", taxId: "A99999999", concept: "SERVICIOS", paymentMethod: "BANCO Y EFECTIVO",
      exemptBase: 20, base21: 100, vat21: 21, base10: 40, vat10: 4, base4: 25, vat4: 1,
      base2: 50, vat2: 1, totalBase: 295, totalVat: 38, withholdingTax: 15, invoiceTotal: 323.20,
    })
    const [header, , mixed, totals] = await readSheet(await buildAccountingWorkbook(rows), "Gastos y Compras Fans")
    expect(header[22]).toBe("OTROS TIPOS DE IVA")
    expect(mixed[5]).toBe("Cafetería")
    expect(mixed[22]).toBe("18%: base 50,00 €, cuota 9,00 €\n20%: base 10,00 €, cuota 2,00 €")
    expect(totals.slice(16, 20)).toEqual([395, 59, 15, 444.20])
  })

  it.each([
    [" transferencia SEPA ", "BANCO"],
    ["Banco", "BANCO"],
    ["pago en efectivo", "EFECTIVO"],
    ["tarjeta regalo", "TARJETA REGALO"],
    [null, "TARJETA, VALE"],
  ])("preserves the accounting payment label for %s", (explicit, label) => {
    const olderInvoice: AccountingInvoiceSource = {
      ...invoice,
      documentType: "GASTO", creditor: null, taxes: [], netTotal: 35, totalVat: 0, totalAmount: 35,
      entity: null, paymentMethod: explicit,
      applications: ["CARD", "VALE", "CARD"].map((type) => ({ payment: { paymentMethod: { type } } })),
    }
    const [row] = buildAccountingRows({ invoices: [olderInvoice], expenses: [], expensesLegacy: [] })
    expect(row).toMatchObject({ concept: "GASTO", exemptBase: 35, entity: null, paymentMethod: label })
  })

  it("uses the current expense category or concept when no creditor is linked", () => {
    const expense = { accrualDate: invoice.issueDate, amount: 25, creditor: null, applications: [], receipt: "", concept: "Caja menor" }
    const rows = buildAccountingRows({
      invoices: [],
      expenses: [{ ...expense, category: { name: "Material" } }, { ...expense, category: { name: "" } }],
      expensesLegacy: [],
    })
    expect(rows).toMatchObject([
      { supplier: "Gasto corriente", taxId: "", concept: "CAJA MENOR", exemptBase: 25 },
      { supplier: "Material", taxId: "", concept: "MATERIAL", exemptBase: 25 },
    ])
  })
})
