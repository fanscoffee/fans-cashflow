"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { shiftSchema, type ShiftFormData } from "@/types/shift"
import { UserRole } from "@/lib/database-enums"
import { isRole } from "@/lib/roles"

interface OpenShiftFormProps {
  openingFund: number
  hasOpenShift: boolean
  dateStr: string
  userRole?: string
  onDateChange?: (date: string) => void
  onSubmit: (data: ShiftFormData) => Promise<void>
}

export function OpenShiftForm({ openingFund, hasOpenShift, dateStr, userRole, onDateChange, onSubmit }: OpenShiftFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ShiftFormData>({
    resolver: zodResolver(shiftSchema),
    defaultValues: { shift: "mañana" },
  })

  return (
    <section className="ui-panel">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Abrir Turno</h2>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label className="block text-sm font-medium text-gray-700">Fecha</label>
          <input
            type="date"
            readOnly={isRole(userRole, UserRole.EMPLOYEE)}
            value={dateStr}
            onChange={onDateChange ? (e) => onDateChange(e.target.value) : undefined}
            className="mt-1 block w-full"
          />
        </div>

        <div className="min-w-0 flex-1">
          <label className="block text-sm font-medium text-gray-700">Turno</label>
          <select
            {...register("shift")}
            className="mt-1 block w-full"
          >
            <option value="mañana">Mañana</option>
            <option value="tarde">Tarde</option>
          </select>
          {errors.shift && (
            <p className="mt-1 text-xs text-red-500">{errors.shift.message}</p>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <label className="block text-sm font-medium text-gray-700">Fondo Inicial</label>
          <input
            type="text"
            readOnly
            value={openingFund.toFixed(2)}
            className="mt-1 block w-full"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting || hasOpenShift}
          className="ui-button ui-button-primary w-full sm:w-auto"
        >
          {isSubmitting ? "Abriendo..." : "Abrir Turno"}
        </button>
      </form>
    </section>
  )
}
