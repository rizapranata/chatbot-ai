import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { SessionDetail, participantLabel } from "../src/features/monitoring/session-detail";
import { participantRoster, type Participant } from "../src/server/monitoring/service";
import { initialState } from "../src/server/learning/machine";
import type { ConceptPlan } from "../src/server/learning/plan";
import type { Database } from "../src/server/db/connection";
const participant: Participant = { code: "P-private-id", group: "CONTROL", fixture: true, participation: null, tests: [], learning: null, events: [], turns: [], notes: [], followups: [] };
describe("readable monitoring", () => {
  it("uses names with distinct account labels and a readable fallback", () => {
    expect(participantLabel({ code: "private", name: "Siswa", username: "siswa-1" }, 0)).toBe("Siswa (siswa-1)");
    expect(participantLabel({ code: "private", name: null, username: "siswa-2" }, 1)).toBe("siswa-2");
    expect(participantLabel(undefined, 2)).toBe("Peserta 3");
  });
  it("explains empty states without displaying internal participant data", () => {
    const html = renderToStaticMarkup(<SessionDetail participant={participant} label="siswa-1" />);
    expect(html).toContain("Pembelajaran siswa-1");
    expect(html).toContain("Belum ada percakapan");
    expect(html).toContain("Belum ada catatan");
    expect(html).not.toContain("P-private-id");
    expect(html).not.toContain("<pre");
  });
  it("translates the current concept and stage into readable progress", () => {
    const plan: ConceptPlan[] = [{ concept: "HYDROSTATIC", route: "LK", targets: [] }];
    const state = initialState(plan, "2026-12-26T01:00:00Z");
    const p = { ...participant, learning: { id: "session-private", plan, state, revision: 1, created_at: "2026-12-26T01:00:00Z", updated_at: "2026-12-26T01:00:00Z", content_version: "private-version" } };
    const html = renderToStaticMarkup(<SessionDetail participant={p} label="siswa-1" />);
    expect(html).toContain("Sedang belajar");
    expect(html).toContain("Tekanan hidrostatis");
    expect(html).toContain("Orientasi");
    expect(html).not.toContain("IN_PROGRESS");
    expect(html).not.toContain("private-version");
  });
  it("shows conversation and note content without audit metadata", () => {
    const p = { ...participant, turns: [{ id: "turn-private", question_id: "question-private", message: "Mengapa benda mengapung?", reply: "Perhatikan gaya apung.", status: "COMPLETED", ai_mode: "DEVELOPMENT", audit: { internal: "secret-audit" }, created_at: "2026-12-26T01:00:00Z", finished_at: null }], notes: [{ id: "note-private", kind: "TECHNICAL", body: "Membantu koneksi internet.", created_at: "2026-12-26T01:00:00Z", author_role: "RESEARCHER" }] };
    const html = renderToStaticMarkup(<SessionDetail participant={p} label="siswa-1" />);
    for (const text of ["Mengapa benda mengapung?", "Perhatikan gaya apung.", "Bantuan teknis", "WIB"]) expect(html).toContain(text);
    for (const text of ["secret-audit", "DEVELOPMENT", "question-private", "turn-private"]) expect(html).not.toContain(text);
  });
});
describe("researcher participant roster", () => {
  const actor = { id: "researcher", role: "RESEARCHER" as const, username: "researcher", expiresAt: "2099-01-01T00:00:00Z" };
  it("rejects a teacher outside the class before loading names", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] });
    const release = vi.fn();
    const db = { pool: { connect: async () => ({ query, release }) } } as unknown as Database;
    await expect(participantRoster(db, { ...actor, role: "TEACHER" }, "00000000-0000-4000-8000-000000000001")).rejects.toMatchObject({ status: 404 });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1][1]).toBe(false);
    expect(release).toHaveBeenCalled();
  });
  it("allows a teacher to read names in their assigned class", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: "class" }] }).mockResolvedValueOnce({ rows: [{ id: "enrollment", name: "Siswa Contoh", username: "siswa" }] });
    const db = { pool: { connect: async () => ({ query, release: vi.fn() }) } } as unknown as Database;
    expect(await participantRoster(db, { ...actor, role: "TEACHER" }, "00000000-0000-4000-8000-000000000001")).toEqual([{ code: "P-enrollment", name: "Siswa Contoh", username: "siswa" }]);
  });
  it("checks class existence and returns the scoped roster separately", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: "class" }], rowCount: 1 }).mockResolvedValueOnce({ rows: [{ id: "enrollment", name: null, username: "student" }] });
    const release = vi.fn();
    const db = { pool: { connect: async () => ({ query, release }) } } as unknown as Database;
    const classId = "00000000-0000-4000-8000-000000000001";
    expect(await participantRoster(db, actor, classId)).toEqual([{ code: "P-enrollment", name: null, username: "student" }]);
    expect(query.mock.calls[1][1]).toEqual([classId]);
    expect(release).toHaveBeenCalled();
  });
});
