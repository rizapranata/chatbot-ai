import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TestSummary, posttestPrerequisite } from "../src/features/monitoring/test-summary";
import { DashboardShell } from "../src/features/dashboard/shell";
import type { TestRecord } from "../src/server/monitoring/service";
vi.mock("next/navigation", () => ({ usePathname: () => "/guru/hasil" }));
const test = (phase: string, status: string, results: TestRecord["results"] = null) => ({ phase, status, results }) as TestRecord;
describe("teacher results", () => {
  it("distinguishes pretest prerequisites from schedule access and posttest progress", () => {
    expect(posttestPrerequisite([])).toBe("Belum mengikuti pretest");
    expect(posttestPrerequisite([test("PRE", "OPEN")])).toBe("Pretest belum selesai");
    for (const status of ["SUBMITTED", "TIMED_OUT"]) expect(posttestPrerequisite([test("PRE", status)])).toContain("mengikuti jadwal akses kelas");
    expect(posttestPrerequisite([test("POST", "OPEN")])).toBe("Sedang mengerjakan posttest");
    expect(posttestPrerequisite([test("POST", "TIMED_OUT")])).toBe("Posttest sudah selesai");
  });
  it("shows stored concept results without inventing grades or exposing provisional results", () => {
    const results: TestRecord["results"] = { items: [
      { id: "1", concept: "PASCAL", category: "SC", subtype: null },
      { id: "2", concept: "PASCAL", category: "MSC", subtype: "PURE" },
    ], concepts: [{ concept: "PASCAL", category: "MSC" }] };
    const html = renderToStaticMarkup(<TestSummary test={test("POST", "SUBMITTED", results)} />);
    expect(html).toContain("1 dari 2 soal: paham konsep");
    expect(html).toContain("Hukum Pascal");
    expect(html).toContain("Ada miskonsepsi");
    expect(renderToStaticMarkup(<TestSummary test={test("POST", "OPEN", results)} />)).not.toContain("paham konsep");
    expect(renderToStaticMarkup(<TestSummary test={test("POST", "SUBMITTED")} />)).toContain("Hasil belum tersedia");
  });
  it("gives teachers distinct routes and highlights the results page", () => {
    const html = renderToStaticMarkup(<DashboardShell identity={{ id: "test", username: "teacher", role: "TEACHER", expiresAt: "2099-01-01T00:00:00Z" }} development={false}><h1>Hasil</h1></DashboardShell>);
    expect(html).toContain('href="/guru/hasil"');
    expect(html).toContain('href="/guru/konfigurasi"');
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*><svg[\s\S]*?<\/svg>Hasil &amp; Peserta<\/a>/);
    expect(html).not.toContain("#monitoring");
    expect(html).not.toContain("Tinjauan sesi");
  });
});
