import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { learningOverview } from "../src/server/learning/overview";
import { initialState } from "../src/server/learning/machine";
import type { ConceptPlan } from "../src/server/learning/plan";
import type { LearningEntry, LearningView } from "../src/features/learning/contracts";
import { LearningOverview } from "../src/features/learning/components/learning-overview";
import { LearningReview } from "../src/features/learning/components/learning-review";
const plan: ConceptPlan[] = [
  { concept: "HYDROSTATIC", route: "MSC", targets: [] },
  { concept: "PASCAL", route: "LK", targets: [] },
  { concept: "ARCHIMEDES", route: "SC", targets: [] },
];
const state = initialState(plan, "2027-01-01T00:00:00Z");
const entry: LearningEntry = { enrollmentId: "e", classCode: "Kelas A", runCode: "Run A", fixture: true, ready: true, reason: "Terbuka", sessionId: "s", canContinue: true };
function html(e: LearningEntry) {
  return renderToStaticMarkup(<LearningOverview entries={[e]} busy={false} error="" onReload={() => {}} onStart={() => {}} />);
}
describe("learning overview", () => {
  it("shows class names in the selector and context instead of internal class and run codes", () => {
    const entries = [
      { ...entry, className: "XI IPA 1", classCode: "K-internal-id", runCode: "Fluida Statis · 8cb58481" },
      { ...entry, enrollmentId: "second-enrollment", className: "XI IPA 2", classCode: "K-other-id" },
    ];
    const rendered = renderToStaticMarkup(<LearningOverview entries={entries} busy={false} error="" onReload={() => {}} onStart={() => {}} />);
    expect(rendered).toContain("Pilih kelas</label>");
    expect(rendered).toContain('value="e" selected="">XI IPA 1</option>');
    expect(rendered).toContain('value="second-enrollment">XI IPA 2</option>');
    expect(rendered).toContain("<strong>XI IPA 1</strong>");
    expect(rendered).not.toContain("K-internal-id");
    expect(rendered).not.toContain("K-other-id");
    expect(rendered).not.toContain("8cb58481");
  });
  it("keeps legacy class labels available when a class name is absent", () => {
    expect(html(entry)).toContain("<strong>Kelas A</strong>");
  });
  it("shows three pending concepts before a session exists", () => {
    const result = learningOverview(null, null, true);
    expect(result.map(c => c.status)).toEqual(["NOT_STARTED", "NOT_STARTED", "NOT_STARTED"]);
  });
  it("distinguishes completed, current and future concepts without treating mastery as completion", () => {
    const result = learningOverview(plan, { ...state, conceptIndex: 1, status: "BLOCKED", mastery: { HYDROSTATIC: "UNMASTERED" } }, false);
    expect(result.map(c => c.status)).toEqual(["COMPLETED", "BLOCKED", "NOT_STARTED"]);
    expect(learningOverview(plan, { ...state, conceptIndex: 2, status: "COMPLETED" }, false).every(c => c.status === "COMPLETED")).toBe(true);
  });
  it("does not disclose diagnosis routes when results are restricted", () => {
    const restricted = learningOverview(plan, state, true);
    expect(new Set(restricted.map(c => c.description)).size).toBe(1);
    expect(restricted[2].description).not.toContain("Perkuat");
    expect(learningOverview(plan, state, false)[2].description).toContain("Perkuat konsep");
  });
  it("locks future concepts and keeps posttest navigation independent of completion", () => {
    const rendered = html({ ...entry, concepts: learningOverview(plan, state, false) });
    expect(rendered).toContain("Lanjutkan");
    expect(rendered.match(/disabled=""/g)).toHaveLength(2);
    expect(rendered).toContain("Selesaikan Tekanan hidrostatis untuk membuka materi ini.");
    expect(rendered).toContain('href="/siswa/tes?phase=POST&amp;enrollment=e"');
  });
  it("shows the class schedule on all concepts without bypassing access prerequisites", () => {
    const rendered = html({ ...entry, ready: false, canContinue: false,
      serverNow: "2027-01-04T00:59:00Z", opensAt: "2027-01-04T01:00:00Z", closesAt: "2027-01-04T02:00:00Z",
      reason: "Selesaikan diagnosis awal.", concepts: learningOverview(plan, null, false) });
    expect(rendered.match(/Dimulai dalam 1 menit/g)).toHaveLength(3);
    expect(rendered.match(/disabled=""/g)).toHaveLength(3);
    expect(rendered).toContain("08.00 WIB");
    expect(rendered).toContain("Selesaikan diagnosis awal.");
    expect(rendered).toContain("Selesaikan Hukum Pascal untuk membuka materi ini.");
  });
  it("offers review links for completed concepts and a closed active session", () => {
    const rendered = html({ ...entry, canContinue: false, concepts: learningOverview(plan, { ...state, conceptIndex: 1 }, false) });
    expect(rendered).toContain("review=HYDROSTATIC");
    expect(rendered).toContain("review=PASCAL");
    expect(rendered).not.toContain("review=ARCHIMEDES");
    expect(rendered).toContain("jadwal belajar ditutup");
  });
  it("does not offer review or start when enrollment access is blocked", () => {
    const rendered = html({ ...entry, ready: false, concepts: learningOverview(plan, { ...state, status: "COMPLETED" }, false) });
    expect(rendered).not.toContain("review=");
    expect(rendered.match(/disabled=""/g)).toHaveLength(3);
  });
  it("reviews only the selected concept without edit controls", () => {
    const session = { history: [
      { concept: "PASCAL", stage: "REFLECTION", feedback: "Refleksi Pascal", evidence: { reflection: "Jawaban Pascal" }, at: "2027-01-01T00:00:00Z" },
      { concept: "HYDROSTATIC", stage: "REFLECTION", feedback: "Refleksi hidro", evidence: {}, at: "2027-01-01T00:00:00Z" },
    ] } as LearningView;
    const rendered = renderToStaticMarkup(<LearningReview session={session} concept="PASCAL" labels={{ reflection: "Refleksi" }} />);
    expect(rendered).toContain("Jawaban Pascal");
    expect(rendered).not.toContain("Refleksi hidro");
    expect(rendered).not.toContain("<textarea");
    expect(rendered).not.toContain("<button");
  });
});
