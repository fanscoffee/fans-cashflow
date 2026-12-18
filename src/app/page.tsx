"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { signIn } from "next-auth/react"
import SignInCard from "@/components/sign-in-card"
import { navigateWithReload } from "@/lib/browser-navigation"
import { normalizeRole, ROLE_REDIRECT } from "@/lib/roles"

const loginSchema = z.object({
  email: z.string().email("Email no válido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
})

type LoginFormData = z.infer<typeof loginSchema>

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  async function onSubmit(data: LoginFormData) {
    setError(null)
    setLoading(true)

    try {
      const result = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
      })

      if (result?.error) {
        setError("Email o contraseña incorrectos")
        return
      }

      // Poll until the session cookie is available
      for (let i = 0; i < 10; i++) {
        const res = await fetch("/api/auth/session")
        const session = await res.json()
        if (session?.user?.role) {
          const role = normalizeRole(session.user.role)
          navigateWithReload(ROLE_REDIRECT[role ?? ""] ?? "/empleado")
          return
        }
        await new Promise((r) => setTimeout(r, 200))
      }

      setError("Error al cargar la sesión")
    } catch {
      setError("Error al iniciar sesión")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-frame">
      <SignInCard>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div className="ui-notice ui-notice-error" role="alert">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              {...register("email")}
              className="mt-1 block w-full"
              aria-invalid={Boolean(errors.email)}
              placeholder="tu@email.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              {...register("password")}
              className="mt-1 block w-full"
              aria-invalid={Boolean(errors.password)}
              placeholder="••••••"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="ui-button ui-button-primary w-full"
          >
            {loading ? "Entrando..." : "Iniciar sesión"}
          </button>
        </form>
      </SignInCard>
    </div>
  )
}
