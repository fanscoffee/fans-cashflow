import AppHeader from "@/components/app-header"
import ReceiptsPanel from "@/components/inventory/receipts-panel"

export default function EmployeeReceiptsPage() {
  return (
    <div className="min-h-dvh">
      <AppHeader title="Fans Cashflow" subtitle="Recepción de mercancía" />

      <main className="app-container app-content">
        <section className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900 sm:p-5">
          <h2 className="font-semibold">Registrar una entrega</h2>
          <p className="mt-1">
            Ten el albarán delante, cuenta los productos que llegan y registra la cantidad realmente recibida.
            También puedes usar <strong>Leer foto / PDF del albarán</strong> para rellenar el formulario y revisar los datos antes de guardar.
            El registro quedará asociado a tu usuario.
          </p>
        </section>

        <ReceiptsPanel canDelete={false} canEdit={false} initialView="create" />
      </main>
    </div>
  )
}
