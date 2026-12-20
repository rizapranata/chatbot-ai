import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardShell } from "../src/features/dashboard/shell";
import { Unavailable } from "../src/features/dashboard/unavailable";

// Synthetic identity; structural checks do not replace keyboard/viewport browser tests.
const identity = {id:"fixture-only",username:"fixture-student",role:"STUDENT" as const,expiresAt:"2099-01-01T00:00:00.000Z"};
describe("dashboard accessible structure", () => {
  it("provides a skip link, focus target, landmark and current role navigation", () => {
    const html=renderToStaticMarkup(<DashboardShell identity={identity} development><h1>Fixture dashboard</h1></DashboardShell>);
    expect(html).toContain('href="#dashboard-main"');
    expect(html).toContain('id="dashboard-main" tabindex="-1"');
    expect(html).toContain('aria-label="Navigasi utama"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('DEVELOPMENT');
    expect(html).not.toContain('href="/guru"');
    expect(html).not.toContain('href="/peneliti"');
    expect(html).toMatch(/<a href="\/siswa\/tes"><span[^>]*>▤<\/span>Posttest<\/a>/);
    expect(html).not.toContain("Posttest belum tersedia");
  });
  it("keeps unavailable actions focusable and associates their explanation", () => {
    const html=renderToStaticMarkup(<Unavailable label="Diagnosis" reason="Instrumen belum tersedia." />);
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-expanded="false"');
    const id=html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain("Instrumen belum tersedia.");
    expect(html).not.toContain('disabled=""');
  });
});
