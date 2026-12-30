import { describe, expect, it } from "vitest";
import type { AssessmentEntry } from "../src/features/assessment/contracts";
import { assessmentAction, assessmentCompletion } from "../src/features/assessment/presentation";

const closesAt = "2026-12-01T10:00:00.000Z";
const deadline = Date.parse(closesAt);
const entry: AssessmentEntry = {
  enrollmentId: "synthetic-enrollment",
  classCode: "Class",
  runCode: "Run",
  phase: "PRE",
  attemptId: null,
  status: null,
  ready: true,
  reason: "Jadwal tes terbuka.",
  closesAt,
  resultsRestricted: true,
};

describe("assessment schedule actions", () => {
  for (const phase of ["PRE", "POST"] as const) {
    it.each([null, "OPEN", "SUBMITTED", "TIMED_OUT"])(`${phase}: disables expired schedules with status %s`, (status) => {
      const action = assessmentAction({ ...entry, phase, status, attemptId: status ? "attempt" : null }, deadline);
      expect(action.disabled).toBe(true);
      expect(action.label).toBe("Jadwal tes berakhir");
      expect(action.description).toContain("Hubungi guru");
      expect(action.description).not.toContain("sudah dikumpulkan");
    });
  }
  it("changes an already loaded action at the exact closing time", () => {
    expect(assessmentAction(entry, deadline - 1).disabled).toBe(false);
    expect(assessmentAction(entry, deadline).disabled).toBe(true);
  });
  it("keeps genuine submission status available during the schedule", () => {
    expect(assessmentAction({ ...entry, attemptId: "attempt", status: "SUBMITTED" }, deadline - 1).label).toBe("Lihat status pengumpulan");
  });
  it("does not let an existing attempt bypass unavailable access", () => {
    expect(assessmentAction({ ...entry, ready: false, attemptId: "attempt", status: "OPEN" }, deadline - 1).disabled).toBe(true);
  });
  it("does not describe a timeout as a submission", () => {
    const action = assessmentAction({ ...entry, attemptId: "attempt", status: "TIMED_OUT" }, deadline - 1);
    expect(action.disabled).toBe(true);
    expect(action.label).toBe("Waktu tes habis");
    const completion = assessmentCompletion("TIMED_OUT");
    expect(completion.title).toBe("Waktu tes berakhir");
    expect(completion.restricted).not.toContain("Tes terkirim");
    expect(completion.description).not.toContain("telah dikumpulkan");
    expect(assessmentCompletion("SUBMITTED").title).toBe("Pengumpulan tercatat");
  });
});
