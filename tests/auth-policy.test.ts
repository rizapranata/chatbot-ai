import { describe, expect, it } from "vitest";
import { getAuthEnvironment } from "../src/config/auth-env";
import { loginInput } from "../src/features/auth/contracts";

describe("auth configuration and request contracts", () => {
  const secret = "unit-test-only-32-characters-secret";
  it("requires a secret and exact trusted origin, with HTTPS outside development loopback", () => {
    expect(() => getAuthEnvironment({})).toThrow();
    for (const url of ["http://example.invalid", "https://example.invalid/path", "https://user:password@example.invalid", "https://example.invalid?unsafe=true"]) {
      expect(() => getAuthEnvironment({ AUTH_SECRET: secret, AUTH_BASE_URL: url })).toThrow();
    }
    expect(() => getAuthEnvironment({ APP_MODE:"RESEARCH", AUTH_SECRET:secret, AUTH_BASE_URL:"http://localhost:3000" })).toThrow();
    expect(() => getAuthEnvironment({ APP_MODE:"RESEARCH", AUTH_SECRET:secret, AUTH_BASE_URL:"https://example.invalid" })).not.toThrow();
  });
  it("normalizes usernames but never accepts role or class in login input", () => {
    expect(loginInput.parse({username:" S-001 ",password:"test"}).username).toBe("s-001");
    expect(loginInput.safeParse({username:"s-001",password:"test",role:"RESEARCHER"}).success).toBe(false);
    expect(loginInput.safeParse({username:"s-001",password:"test",classId:"x"}).success).toBe(false);
  });
});
