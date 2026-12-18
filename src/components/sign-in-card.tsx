import Image from "next/image"
import type { ReactNode } from "react"

export default function SignInCard({ children }: { children: ReactNode }) {
  return (
    <section className="ui-panel w-full max-w-md sm:p-8">
      <header className="mb-6 flex flex-col items-center text-center">
        <Image src="/fans-logo-oscuro.png" alt="Fans" width={96} height={50} loading="eager" className="mb-3 h-auto rounded-md" />
        <h1 className="text-2xl font-bold text-gray-900">Fans Cashflow</h1>
        <p className="mt-1 text-sm text-gray-600">Inicia sesión en tu cuenta</p>
      </header>
      {children}
    </section>
  )
}
