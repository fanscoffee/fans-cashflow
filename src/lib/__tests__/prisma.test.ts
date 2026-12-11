import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("Prisma client cache", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it("replaces a cached client from a previous generated schema", async () => {
    const staleClient = { receipt: {} }
    vi.stubGlobal("prisma", { client: staleClient, generatedClient: class PreviousPrismaClient {} })

    const { prisma } = await import("../prisma")

    expect(prisma).not.toBe(staleClient)
    expect(prisma.receipt.fields.reviewedAt.name).toBe("reviewedAt")
  })

  it("reuses the cached connection when the generated client has not changed", async () => {
    const { PrismaClient } = await import("@/generated/prisma/client")
    const client = { receipt: {} }
    vi.stubGlobal("prisma", { client, generatedClient: PrismaClient })

    expect((await import("../prisma")).prisma).toBe(client)
  })
})
