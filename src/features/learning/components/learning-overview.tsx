import Link from "next/link";
import { LearningScheduleDetails } from "../../scheduling/learning-schedule";
import { useId, useState } from "react";
import { conceptNames, concepts } from "../../assessment/contracts";
import type { LearningEntry } from "../contracts";

const icons = { HYDROSTATIC: "≋", PASCAL: "⇌", ARCHIMEDES: "◒" };
const statusLabels = {
  NOT_STARTED: "Belum dimulai",
  IN_PROGRESS: "Sedang berlangsung",
  COMPLETED: "Selesai",
  BLOCKED: "Perlu bantuan",
};

export function LearningOverview({
  entries,
  busy,
  error,
  onReload,
  onStart,
}: {
  entries: LearningEntry[] | null;
  busy: boolean;
  error: string;
  onReload: () => void;
  onStart: (enrollmentId: string) => void;
}) {
  const selectorId = useId();
  const [selected, setSelected] = useState("");
  const entry =
    entries?.find((e) => e.enrollmentId === selected) ?? entries?.[0];
  const items =
    entry?.concepts ??
    concepts.map((concept) => ({
      concept,
      status: "NOT_STARTED" as const,
      description:
        "Kegiatan tersedia setelah diagnosis awal dan jadwal belajar dibuka.",
    }));
  return (
    <div className="learning-overview">
      <header className="learning-overview-heading">
        <p className="eyebrow">Ruang belajar</p>
        <h1>Satu konsep, satu penemuan baru.</h1>
        <p className="dash-intro">
          Ikuti urutan konsep. Sebelum posttest, lanjutkan sesi dalam jadwal
          pertemuan yang dibuka guru.
        </p>
      </header>
      {error && (
        <section className="dash-panel" role="alert">
          <p>{error}</p>
          <button className="dash-button" disabled={busy} onClick={onReload}>
            Coba muat lagi
          </button>
        </section>
      )}
      {!entries && !error && <p role="status">Memuat kegiatan…</p>}
      {entries?.length === 0 && <p>Belum ada kelas. Hubungi pengelola.</p>}
      {entries && entries.length > 1 && (
        <div className="learning-overview-selector">
          <label htmlFor={selectorId}>Pilih kelas dan pelaksanaan</label>
          <select
            id={selectorId}
            value={entry?.enrollmentId ?? ""}
            disabled={busy}
            onChange={(event) => setSelected(event.target.value)}
          >
            {entries.map((e) => (
              <option key={e.enrollmentId} value={e.enrollmentId}>
                {e.classCode}
                {e.runCode ? ` · ${e.runCode}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {entry && (
        <p className="learning-overview-context">
          <strong>
            {entry.classCode}
            {entry.runCode ? ` · ${entry.runCode}` : ""}
          </strong>{" "}
          · {entry.reason}
          {entry.ready &&
            entry.canContinue === false &&
            items.some((i) => i.status === "IN_PROGRESS") &&
            " Sesi saat ini hanya dapat ditinjau; jadwal belajar ditutup."}
        </p>
      )}
      <div className="learning-overview-grid">
        {items.map((item, index) => {
          const done = item.status === "COMPLETED";
          const locked = index > 0 && items[index - 1].status !== "COMPLETED";
          const canStart =
            !!entry?.ready &&
            entry.canContinue === true &&
            !locked &&
            !done &&
            item.status !== "BLOCKED";
          const canReview =
            !!entry?.ready &&
            !!entry.sessionId &&
            item.status !== "NOT_STARTED";
          return (
            <section
              className="dash-panel learning-concept-card"
              key={item.concept}
              aria-label={conceptNames[item.concept]}
            >
              <span className="learning-concept-icon" aria-hidden="true">
                {icons[item.concept]}
              </span>
              <h2>{conceptNames[item.concept]}</h2>
              <p className="learning-concept-description">{item.description}</p>
              {entry && <LearningScheduleDetails schedule={entry} onBoundary={index === 0 ? onReload : undefined} />}
              <progress
                className="learning-concept-progress"
                max={100}
                value={
                  done ? 100 : item.status === "IN_PROGRESS" ? undefined : 0
                }
                aria-label={`${conceptNames[item.concept]}: ${statusLabels[item.status]}`}
              />
              <div className="learning-concept-footer">
                <span
                  className={`learning-concept-status${done ? " is-complete" : ""}`}
                >
                  {statusLabels[item.status]}
                </span>
                {canReview && !canStart ? (
                  <Link
                    className="dash-button primary"
                    href={`/siswa/belajar?session=${encodeURIComponent(entry!.sessionId!)}&review=${item.concept}`}
                  >
                    Tinjau
                  </Link>
                ) : (
                  <button
                    className="dash-button primary"
                    disabled={busy || !canStart}
                    onClick={() => {
                      if (entry && canStart && !busy)
                        onStart(entry.enrollmentId);
                    }}
                  >
                    {busy
                      ? "Memproses…"
                      : item.status === "IN_PROGRESS"
                        ? "Lanjutkan"
                        : "Mulai belajar"}
                  </button>
                )}
              </div>
              {locked && (
                <small className="learning-concept-lock">
                  Selesaikan {conceptNames[items[index - 1].concept]} untuk membuka materi ini.
                </small>
              )}
            </section>
          );
        })}
      </div>
      <section className="dash-panel learning-posttest-panel">
        <div>
          <h2>Posttest mengikuti jadwal guru</h2>
          <p>
            Termasuk jika kegiatan belum lengkap; status perlakuan tetap
            dicatat.
          </p>
        </div>
        <Link
          className="dash-button"
          href={
            entry
              ? `/siswa/tes?phase=POST&enrollment=${encodeURIComponent(entry.enrollmentId)}`
              : "/siswa/tes?phase=POST"
          }
        >
          Buka posttest
        </Link>
      </section>
    </div>
  );
}
