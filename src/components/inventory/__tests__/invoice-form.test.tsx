import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextRequest } from "next/server"
import { afterEach, expect, it, vi } from "vitest"
import { GET as getDeliveryNotes } from "@/app/api/inventario/facturas/albaranes/route"
import InvoiceForm from "../invoice-form"

const { findReceipts } = vi.hoisted(() => ({ findReceipts: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { receipt: { findMany: findReceipts } } }))
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "partner-1", role: "SOCIO" } }) }))

afterEach(() => vi.unstubAllGlobals())

it("shows each reception's base, VAT and total before linking and sums the selected receptions", async () => {
  const user = userEvent.setup()
  const supplier = { id: "supplier-1", legalName: "Proveedor Uno", taxId: "B12345678" }
  const receivedAt = new Date("2026-10-01T12:00:00Z")
  findReceipts.mockResolvedValue([
    {
      id: "receipt-1",
      deliveryNoteCode: "ALB-001",
      receivedAt,
      transportCost: "2.50",
      lines: [
        { productId: "flour", receivedQuantity: "2.5", unitPrice: "4", product: { purchaseVatPercentage: "4", vatPercentage: "10" } },
        { productId: "coffee", receivedQuantity: "1", unitPrice: "20", product: { purchaseVatPercentage: null, vatPercentage: "10" } },
        { productId: null, receivedQuantity: "2", unitPrice: "5", product: null, genericVatPercentage: "21" },
      ],
    },
    {
      id: "receipt-2",
      deliveryNoteCode: "ALB-002",
      receivedAt,
      transportCost: "0",
      lines: [
        { productId: "bread", receivedQuantity: "2", unitPrice: "4", product: { purchaseVatPercentage: "0", vatPercentage: "4" } },
      ],
    },
  ])
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input, "http://localhost")
    if (url.pathname.endsWith("/albaranes")) return getDeliveryNotes(new NextRequest(url))
    if (url.pathname.endsWith("/proveedores")) return Response.json({ suppliers: [supplier] })
    return Response.json({ products: [] })
  }))

  render(<InvoiceForm onCancel={vi.fn()} onSubmit={vi.fn()} saving={false} />)

  await screen.findByRole("option", { name: /Proveedor Uno/ })
  await user.selectOptions(screen.getByRole("combobox", { name: /^Proveedor/ }), supplier.id)

  const first = await screen.findByRole("checkbox", { name: /ALB-001/ })
  const second = screen.getByRole("checkbox", { name: /ALB-002/ })
  expect(first).toHaveAccessibleName(/Base 40\.00 € IVA 4\.50 € Transporte 2\.50 € Total 47\.00 €/)
  expect(second).toHaveAccessibleName(/Base 8\.00 € IVA 0\.00 € Total 8\.00 €/)

  await user.click(first)
  await user.click(second)
  expect(screen.getByRole("status")).toHaveTextContent("Albaranes seleccionados (2)")
  expect(screen.getByRole("status")).toHaveTextContent("Base 48.00 €")
  expect(screen.getByRole("status")).toHaveTextContent("IVA 4.50 €")
  expect(screen.getByRole("status")).toHaveTextContent("Total 55.00 €")

  await user.click(first)
  expect(screen.getByRole("status")).toHaveTextContent("Total 8.00 €")
})
