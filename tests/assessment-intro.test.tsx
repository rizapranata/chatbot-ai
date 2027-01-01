import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AssessmentIntro } from "../src/features/assessment/components/assessment-intro";
import type { AssessmentEntry } from "../src/features/assessment/contracts";

const entry: AssessmentEntry = {
  enrollmentId: "class-a", classCode: "Kelas A", runCode: "Run A", phase: "PRE",
  attemptId: null, status: null, ready: true, reason: "Jadwal tes terbuka.",
  itemCount: 12, fixture: true, instrumentStatus: "DRAFT",
};
function render(entries: AssessmentEntry[] | null, busy = false, error = "") {
  const onStart = vi.fn();
  const html = renderToStaticMarkup(<AssessmentIntro entries={entries} busy={busy} error={error}
    now={Date.parse("2027-01-01")} onStart={onStart} onReload={() => {}} />);
  expect(onStart).not.toHaveBeenCalled();
  return html;
}
describe("assessment instructions", () => {
  it("uses configured question count and explains all three tiers without starting a test", () => {
    const html = render([entry]);
    for (const text of ["Tidak perlu menebak apa yang diharapkan.", "12 soal", "Pilih jawaban", "Pilih alasan", "Nyatakan keyakinan", "Contoh instrumen demo", "Mulai diagnosis", "Nanti dulu", "disimpan di server"]) expect(html).toContain(text);
    expect(html).not.toContain("disimpan di browser");
  });
  it("keeps other classes and posttests selectable and uses posttest copy", () => {
    const post = { ...entry, phase: "POST" as const, fixture: false, instrumentStatus: "VALIDATED" };
    expect(render([entry, post])).toContain("Pilih tes");
    const html = render([post]);
    expect(html).toContain("Mari lihat pemahamanmu sekarang.");
    expect(html).toContain("Mulai posttest");
    expect(html).toContain("Instrumen tervalidasi");
    expect(html).not.toContain("Contoh instrumen demo");
  });
  it("selects posttest when opened from the learning page", () => {
    const html = renderToStaticMarkup(<AssessmentIntro entries={[entry, { ...entry, phase: "POST" }, { ...entry, enrollmentId: "other", classCode: "Kelas B", phase: "POST" }]}
      initialEnrollmentId="other" initialPhase="POST" busy={false} error="" now={Date.parse("2027-01-01")}
      onStart={() => {}} onReload={() => {}} />);
    expect(html).toContain("Mari lihat pemahamanmu sekarang.");
    expect(html).toContain("Mulai posttest");
    expect(html).toMatch(/<option(?=[^>]*value="other:POST")(?=[^>]*selected="")[^>]*>/);
  });
  it("preserves disabled scheduling, loading and resume states", () => {
    expect(render([{ ...entry, ready: false, reason: "Belum dibuka." }])).toContain('disabled=""');
    expect(render([entry], true)).toContain('disabled=""');
    expect(render([{ ...entry, attemptId: "attempt", status: "OPEN" }])).toContain("Lanjutkan tes");
    expect(render([{ ...entry, attemptId: "attempt", status: "SUBMITTED", resultsRestricted: true }])).toContain("Lihat status pengumpulan");
  });
  it("does not invent question counts or instrument labels before metadata loads", () => {
    const html = render(null);
    expect(html).toContain("Memuat jadwal");
    expect(html).not.toContain("12 soal");
    expect(html).not.toContain("Contoh instrumen demo");
    expect(render([])).toContain("Belum ada kelas");
    expect(render(null, false, "Gagal memuat")).toContain("Coba muat lagi");
  });
});
