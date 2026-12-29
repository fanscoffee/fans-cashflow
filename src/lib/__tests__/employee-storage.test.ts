import { afterEach, beforeEach, expect, it, vi } from "vitest"
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
import { createClient } from "@supabase/supabase-js"
import { getEmployeeStorage } from "../employee-storage"
const getBucket = vi.fn()
const from = vi.fn(() => ({ upload: vi.fn() }))
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test")
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-server-key")
  vi.mocked(createClient).mockReturnValue({ storage: { getBucket, from } } as any)
})
afterEach(() => vi.unstubAllEnvs())
it("refuses a public payroll bucket instead of uploading sensitive files", async () => {
  getBucket.mockResolvedValue({ data: { public: true }, error: null })
  await expect(getEmployeeStorage()).rejects.toMatchObject({ status: 503 })
  expect(from).not.toHaveBeenCalled()
})
it("uses a separate private bucket and server-side credentials", async () => {
  getBucket.mockResolvedValue({ data: { public: false }, error: null })
  await getEmployeeStorage()
  expect(getBucket).toHaveBeenCalledWith("employee-documents")
  expect(from).toHaveBeenCalledWith("employee-documents")
})
it("fails closed if storage configuration is missing", async () => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "")
  await expect(getEmployeeStorage()).rejects.toMatchObject({ status: 503 })
  expect(createClient).not.toHaveBeenCalled()
})
