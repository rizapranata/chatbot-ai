import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardShell } from "../src/features/dashboard/shell";
import { Unavailable } from "../src/features/dashboard/unavailable";

const route = vi.hoisted(() => ({ pathname: "/siswa" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

// Synthetic identity; structural checks do not replace keyboard/viewport browser tests.
const identity = {id:"fixture-only",username:"fixture-student",role:"STUDENT" as const,expiresAt:"2099-01-01T00:00:00.000Z"};
describe("dashboard accessible structure", () => {
  it("provides a skip link, focus target, landmark and current role navigation", () => {
    route.pathname = "/siswa";
    const html=renderToStaticMarkup(<DashboardShell identity={identity} development><h1>Fixture dashboard</h1></DashboardShell>);
    expect(html).toContain('href="#dashboard-main"');
    expect(html).toContain('id="dashboard-main" tabindex="-1"');
    expect(html).toContain('aria-label="Navigasi utama"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('DEVELOPMENT');
    expect(html).not.toContain('href="/guru"');
    expect(html).not.toContain('href="/peneliti"');
    expect(html).toMatch(/<a href="\/siswa\/tes"><svg[^>]*>[\s\S]*?<\/svg>Posttest<\/a>/);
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


describe("researcher page navigation", () => {
  it("keeps class details within the three-menu navigation", () => {
    route.pathname = "/peneliti/kelas/example-class";
    const html = renderToStaticMarkup(<DashboardShell identity={{ ...identity, role: "RESEARCHER" }} development><h1>Detail kelas</h1></DashboardShell>);
    const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)![1];
    expect(nav.match(/<a /g)).toHaveLength(3);
    const active = nav.match(/<a[^>]*aria-current="page"[^>]*>/)![0];
    expect(active).toContain('href="/peneliti/kelas"');
    expect(nav).not.toContain("Pantau pembelajaran");
  });
  it.each([
    ["kelas", "Kelas &amp; peserta"],
    ["jadwal", "Jadwal"],
    ["hasil", "Hasil &amp; ekspor"],
  ])("opens a distinct page and marks only %s active", (path, label) => {
    route.pathname = `/peneliti/${path}`;
    const html = renderToStaticMarkup(<DashboardShell identity={{ ...identity, role: "RESEARCHER" }} development><h1>Page content</h1></DashboardShell>);
    const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)![1];
    expect(nav).not.toContain("#");
    expect(nav.match(/<a /g)).toHaveLength(3);
    expect(nav).not.toContain("Kelola Kegiatan");
    expect(nav).not.toContain("Konfigurasi");
    expect(nav).not.toContain("/peneliti/pantau");
    expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
    const active = nav.match(/<a[^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/)![0];
    expect(active).toContain(`href="/peneliti/${path}"`);
    expect(active).toContain(label);
    expect(html).not.toContain('id="fitur"');
  });
});
