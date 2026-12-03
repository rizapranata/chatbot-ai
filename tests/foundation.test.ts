import { describe, expect, it, vi } from "vitest";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { route } from "../src/server/http/route";
import { requireAuthenticatedAccess } from "../src/server/policies/access";
import { healthService } from "../src/server/services/health";

const base = { APP_MODE: "DEVELOPMENT", DATABASE_URL: "postgresql://localhost/flubot_test" };
describe("environment and isolation", () => {
  it("requires explicit mode and a PostgreSQL URL without leaking secrets", () => {
    expect(() => parseEnvironment({})).toThrow();
    expect(() => parseEnvironment({ ...base, APP_MODE: "production" })).toThrow();
    expect(() => parseEnvironment({ ...base, DATABASE_URL: "secret-invalid-value" })).toThrow("DATABASE_URL");
    try { parseEnvironment({ ...base, DATABASE_URL: "secret-invalid-value" }); }
    catch (e) { expect(String(e)).not.toContain("secret-invalid-value"); }
    expect(() => parseEnvironment({ ...base, DB_POOL_MAX: "0" })).toThrow();
    expect(() => parseEnvironment({ ...base, DB_CONNECT_TIMEOUT_MS: "NaN" })).toThrow();
  });
  it("rejects fixture/migration operations on research or remote databases", () => {
    expect(() => requireDevelopmentDatabase(parseEnvironment(base))).not.toThrow();
    for (const input of [
      { ...base, APP_MODE: "RESEARCH" },
      { ...base, DATABASE_URL: "postgres://localhost/flubot_research" },
      { ...base, DATABASE_URL: "postgres://remote.example/flubot_test" },
    ]) expect(() => requireDevelopmentDatabase(parseEnvironment(input))).toThrow();
  });
});
describe("HTTP boundary", () => {
  it("ignores spoofed identity and request IDs; always denies business access", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await route(async () => requireAuthenticatedAccess())(new Request("http://localhost/api/classes", {
      headers: { "X-Request-ID": "spoofed", "X-Role": "RESEARCHER", Cookie: "session=fixture" },
    }));
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error.code).toBe("AUTHENTICATION_REQUIRED");
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get("X-Request-ID")).toBe(body.requestId);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    log.mockRestore();
  });
  it("does not serialize unexpected exceptions or raw database errors", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await route(async () => { throw new Error("postgres://user:secret@host/private SELECT password"); })(new Request("http://localhost"));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toMatch(/secret|password|postgres/);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|password|postgres/);
    log.mockRestore();
  });
  it("sanitizes invalid environment and failed pool initialization as 503", async () => {
    await expect(healthService(() => { throw new Error("secret"); })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE", status: 503 });
  });
});
