import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { currentMeeting } from "../src/features/scheduling/schedule";
import { LearningScheduleDetails } from "../src/features/scheduling/learning-schedule";
import { assessmentSchedule } from "../src/features/assessment/schedule-countdown";
const first = { opensAt: "2027-01-04T01:00:00Z", closesAt: "2027-01-04T02:00:00Z" };
const next = { opensAt: "2027-01-05T01:00:00Z", closesAt: "2027-01-05T02:00:00Z" };
const schedule = { ...first, closesAt: next.closesAt, meetingWindows: [first, next] };
describe("learning schedules", () => {
  it("selects the next meeting during gaps instead of claiming access is open", () => {
    const now = Date.parse(first.closesAt);
    expect(currentMeeting(schedule, now)).toEqual(next);
    expect(assessmentSchedule(currentMeeting(schedule, now), now).state).toBe("upcoming");
  });
  it("handles opening, final closure and missing schedules", () => {
    expect(currentMeeting(schedule, Date.parse(first.opensAt))).toEqual(first);
    expect(assessmentSchedule(currentMeeting(schedule, Date.parse(next.closesAt)), Date.parse(next.closesAt)).state).toBe("ended");
    expect(currentMeeting({}, 0)).toEqual({});
    expect(currentMeeting({ meetingWindows: [{ opensAt: "invalid" }] }, 0)).toEqual({});
    expect(currentMeeting(first, Date.parse(first.opensAt))).toEqual(first);
  });
  it("renders server-time countdown and explicit WIB dates", () => {
    const html = renderToStaticMarkup(<LearningScheduleDetails schedule={{ ...schedule, serverNow: "2027-01-04T00:59:00Z" }} />);
    expect(html).toContain("Dimulai dalam 1 menit");
    expect(html).toContain("08.00 WIB");
    expect(html).toContain('role="timer"');
    expect(html).toContain('aria-live="off"');
  });
});
