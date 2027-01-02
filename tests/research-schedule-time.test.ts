import { describe, expect, it } from "vitest";
import { defaultScheduleEnd, emptyScheduleTimes, isScheduleRangeComplete } from "../src/features/researcher/schedule-form-time";

describe("research schedule time defaults", () => {
  it.each([
    [45, "08:45"],
    [90, "09:30"],
    [20, "08:20"],
  ])("adds %i minutes to a start time in WIB", (minutes, time) => {
    expect(defaultScheduleEnd({ date: "2035-01-15", time: "08:00" }, minutes))
      .toEqual({ date: "2035-01-15", time });
  });

  it.each([
    ["2035-12-31", "23:30", 45, "2036-01-01", "00:15"],
    ["2036-02-28", "23:30", 90, "2036-02-29", "01:00"],
    ["2035-02-28", "23:30", 90, "2035-03-01", "01:00"],
  ])("rolls %s %s over to the correct date", (date, time, minutes, endDate, endTime) => {
    expect(defaultScheduleEnd({ date, time }, minutes)).toEqual({ date: endDate, time: endTime });
  });

  it.each([
    { date: "", time: "08:00" },
    { date: "2035-01-15", time: "" },
    { date: "2035-02-30", time: "08:00" },
    { date: "2035-01-15", time: "25:00" },
  ])("does not calculate an end for incomplete or invalid input %j", start => {
    expect(defaultScheduleEnd(start, 45)).toEqual({ date: "", time: "" });
  });

  it("requires both endpoints in chronological order to unlock the next stage", () => {
    const range = emptyScheduleTimes().pre;
    expect(isScheduleRangeComplete(range)).toBe(false);
    range.start = { date: "2035-01-15", time: "08:00" };
    expect(isScheduleRangeComplete(range)).toBe(false);
    range.end = defaultScheduleEnd(range.start, 45);
    expect(isScheduleRangeComplete(range)).toBe(true);
    range.end.time = "08:00";
    expect(isScheduleRangeComplete(range)).toBe(false);
    range.end.time = "07:00";
    expect(isScheduleRangeComplete(range)).toBe(false);
    range.end = { date: "2035-01-16", time: "00:15" };
    expect(isScheduleRangeComplete(range)).toBe(true);
    range.start.date = "";
    expect(isScheduleRangeComplete(range)).toBe(false);
  });
});
