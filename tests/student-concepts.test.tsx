import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { concepts } from "../src/features/assessment/contracts";
import { conceptProgress, type ConceptSession } from "../src/features/learning/concept-progress";
import { ConceptCards } from "../src/features/learning/components/concept-cards";
import { readStudentConcepts } from "../src/server/services/student-concepts";
import { listLearning } from "../src/server/learning/service";
import type { Database } from "../src/server/db/connection";
import type { Environment } from "../src/config/env";
import type { Identity } from "../src/server/auth/identity";

vi.mock("../src/server/learning/service", () => ({ listLearning: vi.fn() }));
const actor: Identity = { id: "student-a", username: "student", role: "STUDENT", expiresAt: "2030-01-01" };
const env = { APP_MODE: "DEVELOPMENT" } as Environment;
const session: ConceptSession = { id: "session-a", order: [...concepts], index: 1, status: "IN_PROGRESS", stage: "PREDICTION" };

it("distinguishes completed, current and future concepts without inferring mastery", () => {
  expect(conceptProgress("HYDROSTATIC", session, true, true)).toBe("Selesai");
  expect(conceptProgress("PASCAL", session, true, true)).toBe("Sedang belajar · Prediksi");
  expect(conceptProgress("ARCHIMEDES", session, true, true)).toBe("Menunggu konsep sebelumnya");
  expect(conceptProgress("PASCAL", { ...session, status: "BLOCKED" }, true, true)).toBe("Sesi terhenti");
  expect(conceptProgress("ARCHIMEDES", { ...session, status: "COMPLETED" }, true, true)).toBe("Selesai");
});

it("does not mark unstarted or unavailable learning as ready", () => {
  expect(conceptProgress("HYDROSTATIC", null, false, false)).toBe("Pretest belum selesai");
  expect(conceptProgress("HYDROSTATIC", null, true, false)).toBe("Belum dapat dimulai");
  expect(conceptProgress("HYDROSTATIC", null, true, true)).toBe("Siap dimulai");
  expect(conceptProgress("PASCAL", null, true, true)).toBe("Menunggu konsep sebelumnya");
});

it("rejects unauthenticated and non-student access before reading records", async () => {
  const query = vi.fn();
  const db = { pool: { query } } as unknown as Database;
  await expect(readStudentConcepts(db, env, null)).rejects.toMatchObject({ status: 401 });
  await expect(readStudentConcepts(db, env, { ...actor, role: "TEACHER" })).rejects.toMatchObject({ status: 403 });
  expect(query).not.toHaveBeenCalled();
});

it("keeps multiple enrollments separate and links to the existing authorized session", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [
    { enrollment_id: "a", class_label: "Kelas A", run_code: "Run A", fixture: true, session,
      results: { items: [], concepts: concepts.map(concept => ({ concept, category: "SC" })) } },
    { enrollment_id: "b", class_label: "Kelas B", run_code: "Run B", fixture: false, session: null, results: null },
  ] });
  vi.mocked(listLearning).mockResolvedValue([
    { enrollmentId: "a", classCode: "A", fixture: true, ready: true, reason: "Kegiatan tersedia." },
    { enrollmentId: "b", classCode: "B", fixture: false, ready: false, reason: "Selesaikan pretest." },
  ]);
  const overview = await readStudentConcepts({ pool: { query } } as unknown as Database, env, actor);
  expect(query.mock.calls[0][1]).toEqual([actor.id]);
  expect(query.mock.calls[0][0]).toContain("WHERE e.account_id = $1");
  expect(overview[2].enrollments[0]).toMatchObject({ status: "Menunggu konsep sebelumnya", href: "/siswa/belajar?session=session-a", action: "Lanjutkan Hukum Pascal" });
  expect(overview[0].enrollments[1]).toMatchObject({ status: "Pretest belum selesai", href: "/siswa/tes" });
  expect(JSON.stringify(overview)).not.toContain('"results"');
  const html = renderToStaticMarkup(<ConceptCards overview={overview} />);
  expect(html).toContain("Refleksi dan penerapan");
  expect(html).toContain("Kelas A");
  expect(html).toContain("Kelas B");
  expect(html).not.toContain("Kegiatan belum tersedia");
});

it("preserves the server readiness reason and targets the correct enrollment", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ enrollment_id: "a", class_label: "A", run_code: "Run A", fixture: false, session: null,
    results: { items: [], concepts: concepts.map(concept => ({ concept, category: "MSC" })) } }] });
  vi.mocked(listLearning).mockResolvedValue([{ enrollmentId: "a", classCode: "A", fixture: false, ready: false, reason: "Jadwal belajar ditutup." }]);
  const overview = await readStudentConcepts({ pool: { query } } as unknown as Database, env, actor);
  expect(overview[0].enrollments[0]).toMatchObject({ status: "Belum dapat dimulai", reason: "Jadwal belajar ditutup.", href: "/siswa/belajar?enrollment=a" });
});

it("shows a useful explanation when no class is assigned", () => {
  const html = renderToStaticMarkup(<ConceptCards overview={concepts.map(concept => ({ concept, enrollments: [] }))} />);
  expect(html).toContain("Belum ada kelas yang ditetapkan");
  expect(html).not.toContain('href="/siswa/belajar');
});
