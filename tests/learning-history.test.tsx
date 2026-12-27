import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LearningHistory } from "../src/features/learning/history";
import { readLearningHistory, type LearningHistoryEntry } from "../src/server/services/learning-history";
import type { Database } from "../src/server/db/connection";
import type { Identity } from "../src/server/auth/identity";

const student: Identity = { id: "student-a", username: "student", role: "STUDENT", expiresAt: "2030-01-01" };

describe("learning history", () => {
  it("requires a student identity before querying activities", async () => {
    const query = vi.fn();
    const db = { pool: { query } } as unknown as Database;
    await expect(readLearningHistory(db, null)).rejects.toMatchObject({ status: 401 });
    await expect(readLearningHistory(db, { ...student, role: "TEACHER" })).rejects.toMatchObject({ status: 403 });
    expect(query).not.toHaveBeenCalled();
  });

  it("scopes both activity sources to the authenticated student", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    await expect(readLearningHistory({ pool: { query } } as unknown as Database, student)).resolves.toEqual([]);
    const [sql, params] = query.mock.calls[0];
    expect(params).toEqual([student.id]);
    expect(sql.match(/WHERE e.account_id = \$1/g)).toHaveLength(2);
    expect(sql).not.toMatch(/SELECT\s+\*|responses|results|payload/);
  });

  it("shows an actionable empty state only when no activities exist", () => {
    const html = renderToStaticMarkup(<LearningHistory entries={[]} />);
    expect(html).toContain("Belum ada aktivitas belajar");
    expect(html).toContain('href="/siswa/tes"');
    expect(html).not.toContain("belum tersedia");
  });

  it("renders recorded activity status, stage, class and WIB dates", () => {
    const base: LearningHistoryEntry = {
      id: "one", kind: "PRE", class_label: "Kelas A", run_code: "Kegiatan A", fixture: true,
      status: "SUBMITTED", stage: null,
      started_at: new Date("2026-12-22T01:00:00Z"), updated_at: new Date("2026-12-22T02:00:00Z"),
    };
    const html = renderToStaticMarkup(<LearningHistory entries={[
      base, { ...base, id: "two", kind: "LEARNING", status: "COMPLETED", stage: "APPLICATION" },
      { ...base, id: "three", kind: "POST", status: "TIMED_OUT" },
    ]} />);
    for (const label of ["Diagnosis awal", "Posttest utama", "Sesi belajar", "Dikumpulkan", "Selesai", "Penerapan", "Waktu habis", "Kelas A", "Latihan development", "08.00", "09.00"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Belum ada aktivitas belajar");
    expect(html).toContain('<th scope="col">Kegiatan</th>');
    expect(html).toContain('<th scope="col">Status</th>');
    expect(html).toContain('<th scope="col">Catatan</th>');
    expect(html).toContain('href="/siswa/tes?attempt=one"');
    expect(html).toContain('href="/siswa/belajar?session=two"');
    expect(html).toContain('href="/siswa/tes?attempt=three"');
  });
});
