import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ConceptComparison } from "../src/features/assessment/components/concept-comparison";
import { assessmentAction } from "../src/features/assessment/presentation";

describe("student posttest progress", () => {
  it("distinguishes reinforcement from concept mastery", () => {
    const html = renderToStaticMarkup(<ConceptComparison pre="MSC" post="LK" />);
    expect(html).toContain("PRETEST");
    expect(html).toContain("POSTTEST");
    expect(html).toContain("pemahaman masih perlu diperkuat");
    expect(html).not.toContain("menunjukkan pemahaman konsep");
  });
  it.each([null, "INCOMPLETE"] as const)("does not imply mastery for missing results: %s", post => {
    const html = renderToStaticMarkup(<ConceptComparison pre={null} post={post} />);
    expect(html).toContain("Belum tersedia");
    expect(html).not.toContain("menunjukkan pemahaman konsep");
  });
  it.each(["SUBMITTED", "TIMED_OUT"])("keeps completed POST results accessible after closing: %s", status => {
    const action = assessmentAction({ phase: "POST", status, attemptId: "post", enrollmentId: "enrollment", classCode: "Class", runCode: "Run", ready: false, reason: "Closed", resultsRestricted: false, closesAt: "2020-01-01T00:00:00Z" }, Date.parse("2021-01-01"));
    expect(action.disabled).toBe(false);
    expect(action.label).toBe("Lihat hasil & tindak lanjut");
  });
});
