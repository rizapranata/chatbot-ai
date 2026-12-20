import { afterEach, expect, it, vi } from "vitest";
import { downloadMonitoring } from "../src/features/monitoring/download";
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
it.each(["tests", "summary", "audit"] as const)("downloads %s without navigating to the API", async kind => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValue(new Response("export", { headers: {
    "content-type": kind === "audit" ? "application/json" : "text/csv; charset=utf-8",
    "content-disposition": "attachment; filename=export",
  } }));
  vi.stubGlobal("fetch", fetch);
  const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
  vi.stubGlobal("document", { createElement: vi.fn(() => link), body: { appendChild: vi.fn() } });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  await downloadMonitoring("class", kind);
  expect(fetch).toHaveBeenCalledWith(`/api/monitoring?classId=class&kind=${kind}`, expect.objectContaining({ redirect: "error", credentials: "same-origin" }));
  expect(link.href).toBe("blob:test");
  expect(link.download).toBe(`flubot-${kind}-class.${kind === "audit" ? "json" : "csv"}`);
  expect(link.click).toHaveBeenCalledOnce();
  expect(link.remove).toHaveBeenCalledOnce();
  expect(revoke).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(revoke).toHaveBeenCalledWith("blob:test");
});
it("reports expired sessions instead of downloading the error response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { message: "Sesi berakhir" } }, { status: 401 })));
  await expect(downloadMonitoring("class", "tests")).rejects.toThrow("Sesi berakhir");
});
it("rejects an unexpected HTML page", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html></html>", { headers: { "content-type": "text/html" } })));
  await expect(downloadMonitoring("class", "tests")).rejects.toThrow("Berkas unduhan tidak sesuai");
});
