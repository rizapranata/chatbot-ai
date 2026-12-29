import { describe, expect, it, vi } from "vitest";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { canAdministerAccounts, canManageResearch } from "../src/features/auth/capabilities";
import { roleHome, roles } from "../src/features/auth/contracts";
import { RolePage } from "../src/features/auth/role-page";
import { ClassesPage } from "../src/features/classes/page";
import { ReadinessPage } from "../src/features/run-readiness/page";
import { ResearcherWorkspacePage } from "../src/features/researcher/workspace-page";
import { AccountsPage } from "../src/features/admin/page";
import AdminPage from "../src/app/(dashboard)/admin/page";
import MaterialsPage from "../src/app/(dashboard)/peneliti/materi/page";
import { DashboardShell } from "../src/features/dashboard/shell";

const state = vi.hoisted(() => ({ role: "ADMIN", pathname: "/admin" }));
vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
}));
vi.mock("../src/server/auth/current", () => ({ currentIdentity: async () => state.role === "ANONYMOUS" ? null : ({ id: "synthetic", username: "synthetic", role: state.role, expiresAt: "2099-01-01T00:00:00Z" }) }));
vi.mock("../src/server/db", () => ({ getDatabase: () => ({}) }));
vi.mock("../src/config/env", () => ({ getEnvironment: () => ({ APP_MODE: "DEVELOPMENT" }) }));
vi.mock("../src/server/services/dashboard", () => ({ readDashboard: async () => ({ role: state.role, classrooms: [], runs: [], participantCount: 0 }) }));
vi.mock("../src/server/run-readiness/service", () => ({ readRunReadiness: async () => ({ role: state.role }) }));
vi.mock("../src/features/admin/accounts", () => ({ AccountManager: ({ role }: { role: string }) => <p>Accounts {role}</p> }));
vi.mock("../src/features/classes/manager", () => ({ ClassManager: ({ researcher }: { researcher: boolean }) => <p>{researcher ? "Manage classes" : "Own classes"}</p> }));
vi.mock("../src/features/run-readiness/panel", () => ({ ReadinessPanel: ({ data }: { data: { role: string } }) => <p>Readiness {data.role}</p> }));
vi.mock("../src/features/monitoring/panel", () => ({ MonitoringPanel: () => <p>Shared monitoring</p> }));
vi.mock("../src/features/materials/manager", () => ({ MaterialManager: () => <p>Shared materials</p> }));
vi.mock("../src/features/researcher/schedule", () => ({ ResearchSchedulePage: () => <p>Shared schedule</p> }));

async function html(element: React.ReactNode) {
  const stream = await renderToReadableStream(element, { onError() {} });
  await stream.allReady;
  return new Response(stream).text();
}
describe("Admin capability and shared page boundaries", () => {
  it.each(roles)("keeps explicit capabilities for %s", role => {
    expect(canManageResearch(role)).toBe(role === "ADMIN" || role === "RESEARCHER");
    expect(canAdministerAccounts(role)).toBe(role === "ADMIN");
  });
  it.each(["ADMIN", "RESEARCHER"])("renders every shared research page for %s without changing identity", async role => {
    state.role = role;
    expect(renderToStaticMarkup(await RolePage({ role: "RESEARCHER" }))).toContain("Pantau cakupan penelitian.");
    expect(renderToStaticMarkup(await ClassesPage({ role: "RESEARCHER" }))).toContain("Manage classes");
    expect(renderToStaticMarkup(await ReadinessPage({ role: "RESEARCHER" }))).toContain(`Readiness ${role}`);
    for (const view of ["execution", "participants", "resources"] as const)
      expect(renderToStaticMarkup(await ResearcherWorkspacePage({ view }))).toContain("Shared");
    expect(await html(<MaterialsPage />)).toContain("Shared materials");
  });
  it.each(["STUDENT", "TEACHER", "ANONYMOUS"])("denies research pages to %s", async role => {
    state.role = role;
    await expect(RolePage({ role: "RESEARCHER" })).rejects.toThrow("redirect:");
    await expect(ClassesPage({ role: "RESEARCHER" })).rejects.toThrow("redirect:");
    await expect(ReadinessPage({ role: "RESEARCHER" })).rejects.toThrow("redirect:");
    await expect(ResearcherWorkspacePage({ view: "participants" })).rejects.toThrow("redirect:");
    expect(await html(<MaterialsPage />)).not.toContain("Shared materials");
    expect(await html(<AdminPage />)).not.toContain("Administrasi dan penelitian");
  });
  it("shows Admin account pages and shared research links", async () => {
    state.role = "ADMIN";
    const home = await html(<AdminPage />);
    for (const path of ["kelas", "jadwal", "hasil", "materi", "konfigurasi", "status-bahan"])
      expect(home).toContain(`href="/peneliti/${path}"`);
    expect(home).toContain('href="/admin/akun-guru"');
    expect(home).toContain('href="/admin/akun-siswa"');
    expect(renderToStaticMarkup(await AccountsPage({ role: "TEACHER" }))).toContain("Accounts TEACHER");
    const nav = renderToStaticMarkup(<DashboardShell identity={{ id: "synthetic", username: "synthetic", role: "ADMIN", expiresAt: "2099-01-01T00:00:00Z" }} development><p>Content</p></DashboardShell>);
    expect(nav).toContain("Ruang admin");
    expect(nav).toContain('href="/admin"');
    expect(nav).toContain('href="/peneliti/kelas"');
    expect(nav).not.toContain('href="/admin/kelas"');
    expect(roleHome.ADMIN).toBe("/admin");
    state.role = "RESEARCHER";
    await expect(AccountsPage({ role: "STUDENT" })).rejects.toThrow("redirect:");
    expect(await html(<AdminPage />)).not.toContain("Administrasi dan penelitian");
  });
});
