import { describe, expect, it } from "vitest"
import { publishScheduleSchema, resizeScheduleBlock, scheduleAddDays, scheduleCoverage, scheduleLanes, scheduleMinutes, scheduleMonday, scheduleSegments, scheduleTime, scheduleWeekSchema } from "../employee-schedule"

const block = { id: "a", userId: "worker", date: "2026-12-28", startsAt: 480, endsAt: 960 }
const input = { startsOn: "2026-12-28", expectedRevision: 0, holidayDates: ["2027-01-01"], blocks: [block] }
describe("weekly schedule rules", () => {
  it("uses calendar Mondays and supports weeks across years and leap days", () => {
    expect(scheduleMonday("2027-01-03")).toBe("2026-12-28")
    expect(scheduleMonday("2027-01-04")).toBe("2027-01-04")
    expect(scheduleAddDays("2024-02-28", 1)).toBe("2024-02-29")
    expect(publishScheduleSchema.safeParse(input).success).toBe(true)
  })
  it.each(["oops", "2026-02-30", "2026-12-29", "2200-01-06"])("rejects invalid week %s without crashing", (week) => {
    expect(scheduleWeekSchema.safeParse(week).success).toBe(false)
    expect(publishScheduleSchema.safeParse({ ...input, startsOn: week }).success).toBe(false)
  })
  it.each([[-1, 960], [480, 480], [960, 480], [480, 1441], [480.5, 960]])("rejects invalid time ranges %i to %i", (startsAt, endsAt) => {
    expect(publishScheduleSchema.safeParse({ ...input, blocks: [{ ...block, startsAt, endsAt }] }).success).toBe(false)
  })
  it("allows several people simultaneously and split shifts but not personal overlaps", () => {
    const second = { ...block, startsAt: 960, endsAt: 1200 }
    expect(publishScheduleSchema.safeParse({ ...input, blocks: [block, second, { ...block, userId: "other" }] }).success).toBe(true)
    expect(publishScheduleSchema.safeParse({ ...input, blocks: [block, { ...second, startsAt: 959 }] }).success).toBe(false)
  })
  it("bounds dates and limits for the whole publication", () => {
    expect(publishScheduleSchema.safeParse({ ...input, blocks: [{ ...block, date: "2027-01-04" }] }).success).toBe(false)
    expect(publishScheduleSchema.safeParse({ ...input, holidayDates: ["2026-12-27"] }).success).toBe(false)
    expect(publishScheduleSchema.safeParse({ ...input, expectedRevision: -1 }).success).toBe(false)
    expect(publishScheduleSchema.safeParse({ ...input, blocks: Array(501).fill(block) }).success).toBe(false)
  })
  it("represents local minutes including end-of-day, not instants or paid hours", () => {
    expect(scheduleMinutes("08:15")).toBe(495)
    expect(scheduleMinutes("24:00")).toBe(1440)
    expect(scheduleMinutes("25:10")).toBeNaN()
    expect(scheduleTime(1440)).toBe("24:00")
  })
  it("computes exact simultaneous coverage and reveals minute-level gaps", () => {
    const blocks = [block, { ...block, id: "b", userId: "other", startsAt: 500, endsAt: 900 }, { ...block, id: "c", startsAt: 970, endsAt: 1000 }]
    expect(scheduleCoverage(blocks, block.date, 960, 970)).toEqual([])
    expect(scheduleSegments(blocks, block.date, 480, 1000)).toEqual([
      { startsAt: 480, endsAt: 500, userIds: ["worker"] },
      { startsAt: 500, endsAt: 900, userIds: ["worker", "other"] },
      { startsAt: 900, endsAt: 960, userIds: ["worker"] },
      { startsAt: 960, endsAt: 970, userIds: [] },
      { startsAt: 970, endsAt: 1000, userIds: ["worker"] },
    ])
  })
  it("lays out overlapping employees side by side and reuses columns for adjacent shifts", () => {
    const result = scheduleLanes([block, { ...block, id: "b", userId: "other", startsAt: 500, endsAt: 900 }, { ...block, id: "c", startsAt: 960, endsAt: 1000 }])
    expect(result.map(({ lane, columns }) => [lane, columns])).toEqual([[0, 2], [1, 2], [0, 1]])
  })
  it("resizes one edge in 15-minute steps while preserving the other", () => {
    expect(resizeScheduleBlock(block, "end", 53, [block])).toMatchObject({ startsAt: 480, endsAt: 1020 })
    expect(resizeScheduleBlock(block, "start", -23, [block])).toMatchObject({ startsAt: 450, endsAt: 960 })
    expect(resizeScheduleBlock(block, "end", 4, [block])).toEqual(block)
  })
  it("clamps resizing to 06:30–21:30 and a minimum 15-minute block", () => {
    expect(resizeScheduleBlock(block, "start", -1000, [block]).startsAt).toBe(390)
    expect(resizeScheduleBlock(block, "end", 1000, [block]).endsAt).toBe(1290)
    expect(resizeScheduleBlock(block, "start", 1000, [block]).startsAt).toBe(945)
    expect(resizeScheduleBlock(block, "end", -1000, [block]).endsAt).toBe(495)
  })
  it("stops at adjacent shifts of the same employee without affecting other people/dates", () => {
    const others = [
      block,
      { ...block, id: "previous", startsAt: 390, endsAt: 450 },
      { ...block, id: "next", startsAt: 1050, endsAt: 1200 },
      { ...block, id: "colleague", userId: "other", startsAt: 960, endsAt: 1050 },
      { ...block, id: "other-day", date: "2026-12-29", startsAt: 960, endsAt: 1050 },
    ]
    expect(resizeScheduleBlock(block, "start", -500, others).startsAt).toBe(450)
    expect(resizeScheduleBlock(block, "end", 500, others).endsAt).toBe(1050)
  })
  it("does not truncate historical out-of-hours blocks or change very short records without a gesture", () => {
    const legacy = { ...block, startsAt: 300, endsAt: 1350 }
    expect(resizeScheduleBlock(legacy, "start", 0, [legacy])).toEqual(legacy)
    expect(resizeScheduleBlock(legacy, "end", 1000, [legacy]).endsAt).toBe(1350)
    const short = { ...block, endsAt: 485 }
    expect(resizeScheduleBlock(short, "start", 0, [short])).toEqual(short)
    expect(resizeScheduleBlock(block, "end", NaN, [block])).toEqual(block)
  })
})
