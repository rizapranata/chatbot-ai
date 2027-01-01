import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LearningHistory } from "../src/features/learning/history";
import { historyEntry, readLearningHistory } from "../src/server/services/learning-history";
import type { Database } from "../src/server/db/connection";
import type { Identity } from "../src/server/auth/identity";

const student: Identity = { id: "student-a", username: "student", role: "STUDENT", expiresAt: "2030-01-01" };
const base: Parameters<typeof historyEntry>[0] = {
  id: "enrollment:PRE", activity_id: "one", kind: "PRE", class_label: "Kelas A", run_code: "Kegiatan A", fixture: true,
  status: "SUBMITTED", concept: null, stage: null, item_count: 15, reflection: false, support: false,
  started_at: new Date("2026-12-22T01:00:00Z"), updated_at: new Date("2026-12-22T02:00:00Z"),
};

describe("learning history", () => {
  it("requires a student identity before querying activities", async () => {
    const query = vi.fn();
    const db = { pool: { query } } as unknown as Database;
    await expect(readLearningHistory(db, null)).rejects.toMatchObject({ status: 401 });
    await expect(readLearningHistory(db, { ...student, role: "TEACHER" })).rejects.toMatchObject({ status: 403 });
    expect(query).not.toHaveBeenCalled();
  });

  it("starts from owned enrollments and maps database metadata", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [base] });
    const entries = await readLearningHistory({ pool: { query } } as unknown as Database, student);
    expect(query.mock.calls[0][1]).toEqual([student.id]);
    expect(query.mock.calls[0][0]).toContain("WHERE e.account_id=$1");
    expect(entries[0]).toMatchObject({ title: "Diagnosis awal", note: "15 butir · tiga tingkat", href: "/siswa/tes?attempt=one" });
    expect(entries[0]).not.toHaveProperty("activity_id");
  });

  it("shows registration guidance when no enrollments exist", () => {
    const html = renderToStaticMarkup(<LearningHistory entries={[]} />);
    expect(html).toContain("Belum ada kegiatan terdaftar");
    expect(html).toContain('href="/siswa/tes"');
  });

  it("renders all six planned activities without links or invented timestamps", () => {
    const pending = { ...base, activity_id: null, status: "NOT_STARTED", started_at: null, updated_at: null };
    const entries = [historyEntry(pending),
      ...(["HYDROSTATIC", "PASCAL", "ARCHIMEDES"] as const).map(concept => historyEntry({ ...pending, id: concept, kind: "LEARNING", concept })),
      historyEntry({ ...pending, id: "post", kind: "POST" }),
      historyEntry({ ...pending, id: "follow", kind: "FOLLOWUP", status: "NOT_DONE" })];
    const html = renderToStaticMarkup(<LearningHistory entries={entries} />);
    for (const label of ["Diagnosis awal", "Tekanan hidrostatis", "Hukum Pascal", "Hukum Archimedes", "Posttest utama", "Remediasi ulang", "Belum dimulai", "Belum dilakukan"]) expect(html).toContain(label);
    expect(html).not.toContain("href=");
    expect(html).not.toContain("<time");
    expect(html).toContain("Maksimal satu kali per konsep per posttest");
  });

  it("reports only recorded reflection and support, separately from completion", () => {
    const row = { ...base, kind: "LEARNING" as const, concept: "PASCAL" as const, status: "COMPLETED" };
    expect(historyEntry(row).note).toBe("Kegiatan tercatat");
    expect(historyEntry({ ...row, reflection: true, support: true }).note).toBe("Kegiatan dan refleksi tercatat · Bantuan belajar tercatat");
    expect(historyEntry({ ...row, status: "BLOCKED", stage: "REFLECTION" }).note).toBe("Tahap terakhir: Refleksi");
    expect(historyEntry({ ...row, status: "NOT_STARTED" }).href).toBeNull();
    expect(historyEntry({ ...row, activity_id: null, status: "NOT_APPLICABLE" }).note).toContain("kelompok kontrol");
  });

  it("links followups separately and preserves timeout status", () => {
    const entry = historyEntry({ ...base, kind: "FOLLOWUP", concept: "ARCHIMEDES", status: "TIMED_OUT" });
    expect(entry.href).toBe("/siswa/tindak-lanjut?attempt=one");
    expect(entry.title).toContain("Hukum Archimedes");
    const html = renderToStaticMarkup(<LearningHistory entries={[entry]} />);
    expect(html).toContain("Waktu habis");
    expect(html).toContain("Lihat hasil");
    expect(html).toContain("08.00");
    expect(html).toContain("09.00");
  });

  it("distinguishes continuing tests from viewing completed results", () => {
    expect(historyEntry({ ...base, status: "OPEN" }).action).toBe("Lanjutkan tes");
    expect(historyEntry(base).action).toBe("Lihat hasil");
    const html = renderToStaticMarkup(<LearningHistory entries={[historyEntry(base)]} />);
    expect(html).toContain("Selesai");
    expect(html).toContain("Kelas A");
    expect(html).toContain("Latihan development");
  });
});
