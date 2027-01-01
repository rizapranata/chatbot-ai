import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { assessmentSchedule } from "../src/features/assessment/schedule-countdown";
import { AssessmentSchedules } from "../src/features/assessment/components/schedule-countdown";
import type { AssessmentEntry } from "../src/features/assessment/contracts";
const opensAt = "2027-01-04T09:00:00Z";
const opens = Date.parse(opensAt);
const entry: AssessmentEntry = { enrollmentId: "a", classCode: "Kelas A", runCode: "Run A", phase: "PRE", attemptId: null, status: null, ready: false, reason: "Belum dibuka", opensAt, closesAt: "2027-01-04T10:00:00Z" };
describe("assessment schedule countdown", () => {
  it.each([
    [((2 * 24 + 3) * 60 + 5) * 60000, "2 hari 3 jam 5 menit"],
    [3 * 3600000, "3 jam"], [5 * 60000, "5 menit"], [59000, "59 detik"], [1, "1 detik"],
  ])("formats %i milliseconds before opening", (remaining, label) => {
    expect(assessmentSchedule(entry, opens - remaining)).toEqual({ state: "upcoming", label: `Dimulai dalam ${label}` });
  });
  it("switches at the exact opening and closing boundaries", () => {
    expect(assessmentSchedule(entry, opens).state).toBe("open");
    expect(assessmentSchedule(entry, Date.parse(entry.closesAt!) - 1).state).toBe("open");
    expect(assessmentSchedule(entry, Date.parse(entry.closesAt!))).toEqual({ state: "ended", label: "Sesi sudah berakhir" });
    expect(assessmentSchedule({ ...entry, status: "SUBMITTED" }, Date.parse(entry.closesAt!)).state).toBe("ended");
  });
  it("does not promise access to an unreleased posttest", () => {
    expect(assessmentSchedule({ ...entry, phase: "POST", released: false }, opens).state).toBe("waiting");
    expect(assessmentSchedule({ ...entry, phase: "POST", released: true }, opens).state).toBe("open");
  });
  it("handles missing and invalid schedules without invalid countdowns", () => {
    expect(assessmentSchedule({ ...entry, opensAt: null }, opens).state).toBe("unscheduled");
    expect(assessmentSchedule({ ...entry, opensAt: "invalid" }, opens).state).toBe("unscheduled");
    expect(assessmentSchedule({ ...entry, closesAt: null }, opens).state).toBe("unscheduled");
  });
  it("shows each class, its own status and exact WIB times", () => {
    const html = renderToStaticMarkup(<AssessmentSchedules entries={[entry, { ...entry, enrollmentId: "b", classCode: "Kelas B", phase: "POST", closesAt: "2027-01-01T00:00:00Z" }]}
      now={opens - 60000} selectedKey="a:PRE" onSelect={() => {}} />);
    for (const text of ["Kelas A", "Kelas B", "Dimulai dalam 1 menit", "Sesi sudah berakhir", "16.00 WIB", "17.00 WIB", "Dipilih", "Pilih tes"]) expect(html).toContain(text);
    expect(html).toContain('role="timer"');
    expect(html).toContain('aria-live="off"');
  });
  it("shows planned-opening caveat and blocked-access reason", () => {
    const render = (e: AssessmentEntry, now: number) => renderToStaticMarkup(<AssessmentSchedules entries={[e]} now={now} selectedKey="" onSelect={() => {}} />);
    expect(render({ ...entry, phase: "POST", released: false }, opens - 1000)).toContain("akses menunggu pembukaan guru");
    expect(render({ ...entry, reason: "Selesaikan pretest terlebih dahulu." }, opens)).toContain("Selesaikan pretest terlebih dahulu.");
  });
});
