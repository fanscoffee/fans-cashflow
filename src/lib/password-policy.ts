import { z } from "zod"

export const MIN_NEW_PASSWORD_LENGTH = 15
const commonPasswords = new Set(["123456789012345", "passwordpassword", "adminadminadmin", "qwertyqwertyqwerty", "contraseñacontraseña"])

// Solo altas y cambios: no impedir el acceso con contraseñas anteriores.
export const newPasswordSchema = z.string()
  .min(MIN_NEW_PASSWORD_LENGTH, "Utiliza una contraseña de al menos 15 caracteres")
  .refine((value) => Array.from(value.trim()).length >= MIN_NEW_PASSWORD_LENGTH, "Utiliza al menos 15 caracteres sin contar espacios en los extremos")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "La contraseña supera el límite de 72 bytes")
  .refine((value) => !commonPasswords.has(value.trim().toLowerCase()) && !/^(.)\1+$/u.test(value.trim()), "Elige una contraseña menos predecible")
