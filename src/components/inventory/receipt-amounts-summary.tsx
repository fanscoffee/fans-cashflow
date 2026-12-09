import type { ReceiptAmounts } from "@/lib/receipt-amounts"

export default function ReceiptAmountsSummary({ amounts }: { amounts: ReceiptAmounts }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-gray-700">
      <span className="whitespace-nowrap">Base {amounts.base.toFixed(2)} €</span>{" "}
      <span className="whitespace-nowrap">IVA {amounts.vat.toFixed(2)} €</span>{" "}
      {amounts.transport !== 0 && (
        <>
          <span className="whitespace-nowrap">Transporte {amounts.transport.toFixed(2)} €</span>{" "}
        </>
      )}
      <span className="whitespace-nowrap font-semibold text-gray-900">Total {amounts.total.toFixed(2)} €</span>
    </span>
  )
}
