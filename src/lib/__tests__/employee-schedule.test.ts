import { describe, expect, it } from "vitest"
import { publishScheduleSchema, scheduleAddDays, scheduleCoverage, scheduleLanes, scheduleMinutes, scheduleMonday, scheduleSegments, scheduleTime, scheduleWeekSchema } from "../employee-schedule"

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
})
