import { z } from "zod"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole } from "@/lib/roles"

export function canCorrectFundAdditions(role?: string) {
  return hasAnyRole(role, [UserRole.ADMIN, UserRole.PARTNER])
}

export const fundAmountSchema = z.number().finite().min(0.01, "El importe debe ser mayor que cero")
  .max(99_999_999.99, "El importe es demasiado alto").multipleOf(0.01, "Introduce como máximo dos decimales")
export const fundAdditionIdSchema = z.string().trim().min(1).max(100)
export const fundCorrectionSchema = z.object({
  amount: fundAmountSchema,
  reason: z.string().trim().min(3, "Indica el motivo de la corrección").max(500),
  expectedRevision: z.number().int().nonnegative(),
  expectedAmount: fundAmountSchema,
  expectedImpact: z.object({
    openShiftId: fundAdditionIdSchema.nullable(),
    fund: z.number().finite(),
  }).strict(),
}).strict()

export interface FundCorrectionPreview {
  additionId: string
  revision: number
  previousAmount: number
  amount: number
  difference: number
  fund: number
  resultingFund: number
  openShift: { id: string; date: string; shift: string } | null
}

export interface FundAdditionRecord {
  id: string
  amount: number | string
  originalAmount?: number | string
  revision?: number
  description: string | null
  createdAt: string
  createdBy: { name: string | null; email: string }
  corrections?: {
    id: string; revision: number; previousAmount: number | string; amount: number | string
    difference: number | string; reason: string; createdAt: string; appliedShiftId: string | null
    createdBy: { name: string | null; email: string }
  }[]
}
