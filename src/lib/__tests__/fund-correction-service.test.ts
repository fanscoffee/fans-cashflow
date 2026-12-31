import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: vi.fn(), $executeRaw: vi.fn(),
  fundAddition: { findUnique: vi.fn(), aggregate: vi.fn() },
  fundAdditionCorrection: { create: vi.fn(), aggregate: vi.fn(), updateMany: vi.fn() },
  shift: { findFirst: vi.fn(), update: vi.fn() }, auditEvent: { create: vi.fn() },
} }))
import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import { correctFundAddition, previewFundCorrection, pendingFundCorrections, consumeFundCorrections, readCurrentFund } from "../fund-correction-service"
import { fundAmountSchema } from "../fund-corrections"

const actor = { id: "manager", role: "SOCIO" }
const addition = { id: "addition", amount: new Prisma.Decimal(280), corrections: [] }
const openShift = { id: "open", date: new Date("2026-12-31T00:00:00Z"), shift: "tarde", openingFund: 500, closingFund: 450 }
const input = { amount: 180, reason: "Error al introducir el importe", expectedAmount: 280, expectedRevision: 0, expectedImpact: { openShiftId: "open", fund: 450 } }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
  vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue(addition as any)
  vi.mocked(prisma.shift.findFirst).mockResolvedValue(openShift as any)
  vi.mocked(prisma.fundAdditionCorrection.create).mockResolvedValue({ id: "correction", revision: 1 } as any)
  vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: null } } as any)
})

describe("fund correction validation", () => {
  it.each([0, -1, 0.001, 12.345, Infinity, NaN, 100000000])("rejects invalid corrected amount %s", (amount) => {
    expect(fundAmountSchema.safeParse(amount).success).toBe(false)
  })
  it.each([0.01, 0.29, 180, 99999999.99])("accepts a bounded amount in cents %s", (amount) => {
    expect(fundAmountSchema.safeParse(amount).success).toBe(true)
  })
  it.each(["EMPLOYEE", "EMPLEADO", "BAKERY", "OBRADOR", "unknown"])("does not grant %s correction or preview access", async (role) => {
    await expect(correctFundAddition({ ...actor, role }, "addition", input)).rejects.toMatchObject({ status: 403 })
    await expect(previewFundCorrection({ ...actor, role }, "addition", 180)).rejects.toMatchObject({ status: 403 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
  it.each([
    { ...input, reason: " " }, { ...input, reason: "x".repeat(501) }, { ...input, expectedRevision: undefined },
    { ...input, expectedImpact: undefined }, { ...input, createdById: "somebody" }, { ...input, amount: 1.005 },
  ])("rejects invalid correction before locking: %j", async (body) => {
    await expect(correctFundAddition(actor, "addition", body)).rejects.toHaveProperty("issues")
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})

describe("audited rectification of an original deposit", () => {
  it("previews 280→180 without writing, with the current fund and the open shift", async () => {
    expect(await previewFundCorrection(actor, "addition", 180)).toEqual({
      additionId: "addition", revision: 0, previousAmount: 280, amount: 180, difference: -100,
      fund: 450, resultingFund: 350, openShift: { id: "open", date: "2026-12-31", shift: "tarde" },
    })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
    expect(prisma.shift.update).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" })
  })
  it.each(["ADMIN", "PARTNER", "SOCIO"])("lets %s correct a deposit without changing the original, sales, expenses or previous closures", async (role) => {
    expect(await correctFundAddition({ ...actor, role }, "addition", input)).toMatchObject({ amount: 180, difference: -100, revision: 1 })
    const creation = vi.mocked(prisma.fundAdditionCorrection.create).mock.calls[0][0]!.data
    expect(creation).toMatchObject({ fundAdditionId: "addition", previousAmount: 280, amount: 180, createdById: "manager", appliedShiftId: "open", reason: input.reason, revision: 1 })
    expect(creation.difference?.toString()).toBe("-100")
    const update = vi.mocked(prisma.shift.update).mock.calls[0][0]!
    expect(Object.keys(update.data)).toEqual(["openingFund", "closingFund"])
    expect((update.data.openingFund as any).increment.toString()).toBe("-100")
    expect((update.data.closingFund as any).increment.toString()).toBe("-100")
    expect(update.where).toEqual({ id: "open" })
    expect(prisma.auditEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      actorId: "manager", action: "FUND_ADDITION_CORRECTED", recordType: "FundAddition", recordId: "addition",
      before: { amount: 280, revision: 0, fund: 450 },
      after: { correctionId: "correction", amount: 180, revision: 1, difference: -100, fund: 350, appliedShiftId: "open" },
    }) })
    expect(prisma.$executeRaw).toHaveBeenCalledOnce()
    expect(vi.mocked(prisma.$executeRaw).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(prisma.fundAddition.findUnique).mock.invocationCallOrder[0])
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "ReadCommitted", timeout: 15000 })
  })
  it("uses the last correction, not the original amount, when correcting again", async () => {
    vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue({ ...addition, corrections: [{ amount: 180, revision: 1 }] } as any)
    const result = await correctFundAddition(actor, "addition", { ...input, amount: 190.29, expectedAmount: 180, expectedRevision: 1 })
    expect(result).toMatchObject({ previousAmount: 180, amount: 190.29, difference: 10.29, resultingFund: 460.29 })
  })
  it("refuses a stale revision even if the amount was changed away and back", async () => {
    vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue({ ...addition, corrections: [{ amount: 280, revision: 2 }] } as any)
    await expect(correctFundAddition(actor, "addition", input)).rejects.toMatchObject({ status: 409 })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
  })
  it.each([
    { ...input, expectedAmount: 270 }, { ...input, expectedImpact: { openShiftId: "other", fund: 450 } },
    { ...input, expectedImpact: { openShiftId: "open", fund: 460 } },
  ])("requires the reviewed amount, turn and fund to remain current", async (body) => {
    await expect(correctFundAddition(actor, "addition", body)).rejects.toMatchObject({ status: 409 })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
    expect(prisma.shift.update).not.toHaveBeenCalled()
  })
  it("rejects duplicate replay after a successful correction without applying the delta twice", async () => {
    vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue({ ...addition, corrections: [{ amount: 180, revision: 1 }] } as any)
    await expect(correctFundAddition(actor, "addition", input)).rejects.toMatchObject({ status: 409 })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
  })
  it("rejects a no-op and a missing deposit", async () => {
    await expect(previewFundCorrection(actor, "addition", 280)).rejects.toMatchObject({ status: 400 })
    vi.mocked(prisma.fundAddition.findUnique).mockResolvedValue(null)
    await expect(correctFundAddition(actor, "addition", input)).rejects.toMatchObject({ status: 404 })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
  })
  it("allows a visible deficit without hiding or clamping the amount", async () => {
    vi.mocked(prisma.shift.findFirst).mockResolvedValue({ ...openShift, closingFund: 50 } as any)
    expect(await previewFundCorrection(actor, "addition", 180)).toMatchObject({ fund: 50, resultingFund: -50 })
  })
  it("refuses an overflow of either opening or closing balance", async () => {
    vi.mocked(prisma.shift.findFirst).mockResolvedValue({ ...openShift, openingFund: 99999999.99 } as any)
    await expect(previewFundCorrection(actor, "addition", 380)).rejects.toMatchObject({ status: 400 })
    expect(prisma.fundAdditionCorrection.create).not.toHaveBeenCalled()
  })
  it("fails the transaction when audit fails instead of reporting success", async () => {
    vi.mocked(prisma.auditEvent.create).mockRejectedValue(new Error("audit failed"))
    await expect(correctFundAddition(actor, "addition", input)).rejects.toThrow("audit failed")
    expect(prisma.$transaction).toHaveBeenCalledOnce()
  })
  it("keeps a correction pending without rewriting the last closed shift", async () => {
    vi.mocked(prisma.shift.findFirst).mockResolvedValueOnce(null).mockResolvedValueOnce({ ...openShift, status: "CERRADO" } as any)
    vi.mocked(prisma.fundAddition.aggregate).mockResolvedValue({ _sum: { amount: 280 } } as any)
    vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: -10 } } as any)
    const result = await correctFundAddition(actor, "addition", { ...input, expectedImpact: { openShiftId: null, fund: 720 } })
    expect(result).toMatchObject({ openShift: null, fund: 720, resultingFund: 620 })
    expect(prisma.fundAdditionCorrection.create).toHaveBeenCalledWith({ data: expect.objectContaining({ appliedShiftId: null }) })
    expect(prisma.shift.update).not.toHaveBeenCalled()
  })
  it("sums and consumes only unapplied entries, not corrections already inherited by shifts", async () => {
    vi.mocked(prisma.fundAdditionCorrection.aggregate).mockResolvedValue({ _sum: { difference: -100 } } as any)
    expect((await pendingFundCorrections(prisma as any)).toString()).toBe("-100")
    await consumeFundCorrections(prisma as any, "next")
    expect(prisma.fundAdditionCorrection.updateMany).toHaveBeenCalledWith({ where: { appliedShiftId: null }, data: { appliedShiftId: "next" } })
  })
})

it("serializes two simultaneous corrections of the same original deposit (simulated fund lock, not PostgreSQL)", async () => {
  const corrections: any[] = []
  let balance = new Prisma.Decimal(450)
  let tail = Promise.resolve()
  vi.mocked(prisma.fundAddition.findUnique).mockImplementation((async () => ({ ...addition, corrections: corrections.slice(-1) })) as any)
  vi.mocked(prisma.shift.findFirst).mockImplementation((async () => ({ ...openShift, closingFund: balance })) as any)
  vi.mocked(prisma.fundAdditionCorrection.create).mockImplementation((async ({ data }: any) => {
    const row = { id: "correction", ...data }
    corrections.push(row)
    return row
  }) as any)
  vi.mocked(prisma.shift.update).mockImplementation((async ({ data }: any) => {
    balance = balance.plus(data.closingFund.increment)
    return { ...openShift, closingFund: balance } as any
  }) as any)
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
    let release!: () => void
    const tx = { ...prisma, $executeRaw: async () => {
      const previous = tail
      tail = new Promise<void>((done) => { release = done })
      await previous
      return 1
    } }
    try { return await callback(tx) } finally { release?.() }
  })
  const outcomes = await Promise.allSettled([
    correctFundAddition(actor, "addition", input),
    correctFundAddition({ ...actor, id: "other-manager" }, "addition", { ...input, amount: 190 }),
  ])
  expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1)
  expect(outcomes.find((result) => result.status === "rejected")).toMatchObject({ reason: { status: 409 } })
  expect(corrections).toHaveLength(1)
  expect(balance.toString()).toBe("350")
  expect(prisma.auditEvent.create).toHaveBeenCalledOnce()
})

it("carries pending corrections exactly once through an opening, closing and reopening (in-memory lifecycle)", async () => {
  const corrections: any[] = []
  let active: any = null
  let last: any = null
  let unconsumedDeposit = 280
  vi.mocked(prisma.fundAddition.findUnique).mockImplementation((async () => ({ ...addition, corrections: corrections.slice(-1) })) as any)
  vi.mocked(prisma.shift.findFirst).mockImplementation((async ({ where }: any) => where ? active : last) as any)
  vi.mocked(prisma.fundAddition.aggregate).mockImplementation((async () => ({ _sum: { amount: unconsumedDeposit } })) as any)
  vi.mocked(prisma.fundAdditionCorrection.aggregate).mockImplementation((async () => ({
    _sum: { difference: corrections.filter((row) => row.appliedShiftId === null).reduce((sum, row) => sum.plus(row.difference), new Prisma.Decimal(0)) },
  })) as any)
  vi.mocked(prisma.fundAdditionCorrection.create).mockImplementation((async ({ data }: any) => {
    const row = { id: `correction-${corrections.length + 1}`, ...data }
    corrections.push(row)
    return row
  }) as any)
  vi.mocked(prisma.fundAdditionCorrection.updateMany).mockImplementation((async ({ data }: any) => {
    corrections.filter((row) => row.appliedShiftId === null).forEach((row) => { row.appliedShiftId = data.appliedShiftId })
    return { count: 1 }
  }) as any)
  await correctFundAddition(actor, "addition", { ...input, expectedImpact: { openShiftId: null, fund: 280 } })
  expect((await readCurrentFund(prisma as any)).fund.toString()).toBe("180")
  expect(corrections[0].appliedShiftId).toBeNull()
  const opening = new Prisma.Decimal(unconsumedDeposit).plus(await pendingFundCorrections(prisma as any))
  active = { ...openShift, id: "next", openingFund: opening, closingFund: opening }
  await consumeFundCorrections(prisma as any, "next")
  expect((await readCurrentFund(prisma as any)).fund.toString()).toBe("180")
  last = { ...active, status: "CERRADO", closedAt: new Date("2026-12-31T20:00:00Z") }
  active = null; unconsumedDeposit = 0
  expect((await readCurrentFund(prisma as any)).fund.toString()).toBe("180")
  expect((await pendingFundCorrections(prisma as any)).toString()).toBe("0")
  await correctFundAddition(actor, "addition", { ...input, amount: 190, expectedAmount: 180, expectedRevision: 1, expectedImpact: { openShiftId: null, fund: 180 } })
  expect((await readCurrentFund(prisma as any)).fund.toString()).toBe("190")
  const reopenedFund = new Prisma.Decimal(last.openingFund).plus(await pendingFundCorrections(prisma as any))
  active = { ...last, openingFund: reopenedFund, closingFund: reopenedFund, status: "ABIERTO" }
  await consumeFundCorrections(prisma as any, "next")
  expect((await readCurrentFund(prisma as any)).fund.toString()).toBe("190")
  expect((await pendingFundCorrections(prisma as any)).toString()).toBe("0")
  expect(corrections.map((row) => row.revision)).toEqual([1, 2])
  expect(addition.amount.toString()).toBe("280")
  expect(prisma.shift.update).not.toHaveBeenCalled()
})
