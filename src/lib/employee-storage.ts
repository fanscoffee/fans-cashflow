import { createClient } from "@supabase/supabase-js"
import { EmployeeProfileError } from "@/lib/employee-profile-service"

export const employeeStorageBucket = "employee-documents"
export const maxPayslipBytes = 6 * 1024 * 1024

export async function getEmployeeStorage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new EmployeeProfileError("El almacenamiento privado de nóminas no está configurado", 503)
  const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const bucket = await client.storage.getBucket(employeeStorageBucket)
  if (bucket.error || !bucket.data || bucket.data.public !== false) {
    throw new EmployeeProfileError("Configura el depósito employee-documents como privado antes de gestionar nóminas", 503)
  }
  return client.storage.from(employeeStorageBucket)
}
