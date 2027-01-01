import Link from "next/link";
import { useId, useState } from "react";
import { StatusPanel } from "@/components/status-panel";
import type { AssessmentEntry } from "../contracts";
import { AssessmentSchedules } from "./schedule-countdown";
import { assessmentAction } from "../presentation";

const steps = [
  ["Pilih jawaban", "Tentukan jawaban untuk situasi yang diberikan."],
  ["Pilih alasan", "Pilih penjelasan yang mendasari jawabanmu."],
  ["Nyatakan keyakinan", "Yakin atau tidak yakin terhadap jawaban dan alasan."],
];
const entryKey = (entry: AssessmentEntry) =>
  `${entry.enrollmentId}:${entry.phase}`;

export function AssessmentIntro({
  entries,
  busy,
  error,
  now,
  onReload,
  onStart,
  initialPhase = "PRE",
  initialEnrollmentId,
}: {
  initialEnrollmentId?: string | null;
  initialPhase?: "PRE" | "POST";
  entries: AssessmentEntry[] | null;
  busy: boolean;
  error: string;
  now: number;
  onReload: () => void;
  onStart: (entry: AssessmentEntry) => void;
}) {
  const selectId = useId();
  const [selected, setSelected] = useState("");
  const entry =
    entries?.find((e) => entryKey(e) === selected) ??
    entries?.find(
      (e) => e.phase === initialPhase && e.enrollmentId === initialEnrollmentId,
    ) ??
    entries?.find((e) => e.phase === initialPhase) ??
    entries?.[0];
  const post = entry?.phase === "POST";
  const action = entry ? assessmentAction(entry, now) : null;
  const label =
    action && entry && !entry.attemptId && !action.disabled
      ? post
        ? "Mulai posttest"
        : "Mulai diagnosis"
      : (action?.label ?? "Mulai diagnosis");
  const badge = entry?.fixture
    ? "Contoh instrumen demo"
    : entry?.instrumentStatus === "DRAFT"
      ? "Instrumen draf · belum tervalidasi"
      : entry?.instrumentStatus === "VALIDATED"
        ? "Instrumen tervalidasi"
        : null;

  return (
    <div className="assessment-intro">
      <header className="assessment-intro-heading">
        <p className="eyebrow">{post ? "Posttest" : "Diagnosis awal"}</p>
        <h1>
          {post
            ? "Mari lihat pemahamanmu sekarang."
            : "Tidak perlu menebak apa yang diharapkan."}
        </h1>
        <p className="dash-intro">
          Jawab sesuai pemahamanmu sendiri. Pilihan “tidak yakin” membantu
          menentukan dukungan yang tepat.
        </p>
      </header>
      {error && (
        <StatusPanel title="Belum dapat melanjutkan" error>
          <p>{error}</p>
          <button className="dash-button" disabled={busy} onClick={onReload}>
            Coba muat lagi
          </button>
        </StatusPanel>
      )}
      {!entries && !error && <p role="status">Memuat jadwal…</p>}
      {entries?.length === 0 && (
        <StatusPanel title="Belum ada kelas">
          <p>Hubungi pengelola untuk penempatan kelas.</p>
        </StatusPanel>
      )}
      {!!entries?.length && <AssessmentSchedules entries={entries} now={now}
        selectedKey={entry ? entryKey(entry) : ""} onSelect={setSelected} />}
      <section
        className="dash-panel assessment-intro-panel"
        aria-label="Petunjuk diagnosis dan tes"
      >
        {entries && entries.length > 1 && (
          <div className="assessment-intro-selector">
            <label htmlFor={selectId}>Pilih tes</label>
            <select
              id={selectId}
              value={entry ? entryKey(entry) : ""}
              disabled={busy}
              onChange={(event) => setSelected(event.target.value)}
            >
              {entries.map((e) => (
                <option key={entryKey(e)} value={entryKey(e)}>
                  {e.phase === "PRE" ? "Diagnosis awal" : "Posttest"} ·{" "}
                  {e.classCode} · {e.runCode}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="assessment-intro-card-heading">
          <h2>
            {entry?.itemCount
              ? `${entry.itemCount} soal · tiga tingkat jawaban`
              : "Tiga tingkat jawaban"}
          </h2>
          {badge && (
            <span
              className={`assessment-intro-badge${entry?.fixture || entry?.instrumentStatus === "DRAFT" ? " is-demo" : ""}`}
            >
              {badge}
            </span>
          )}
        </div>
        <ol className="assessment-intro-steps">
          {steps.map(([title, description], index) => (
            <li key={title}>
              <span className="assessment-intro-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
        <div className="assessment-intro-notice">
          <p>
            Jawaban disimpan di server setelah ada konfirmasi tersimpan. Waktu
            tes dimulai saat kamu menekan tombol mulai dan tetap berjalan
            meskipun browser ditutup.
          </p>
          {entry?.fixture && (
            <p>
              Soal demo digunakan untuk latihan alur, bukan instrumen
              penelitian.
            </p>
          )}
          {!entry?.fixture && entry?.instrumentStatus === "DRAFT" && (
            <p>Instrumen ini masih berupa draf dan belum tervalidasi.</p>
          )}
        </div>
        {entry && (
          <p className="assessment-intro-availability" aria-live="polite">
            <strong>
              {entry.classCode} · {entry.runCode}
            </strong>
            <span>{action?.description}</span>
          </p>
        )}
        <div className="assessment-intro-actions">
          <button
            className="dash-button primary"
            disabled={busy || !entry || !!action?.disabled}
            onClick={() => {
              if (entry && !busy && action && !action.disabled) onStart(entry);
            }}
          >
            {busy ? "Memuat…" : label}
          </button>
          <Link className="assessment-intro-later" href="/siswa">
            Nanti dulu
          </Link>
        </div>
      </section>
    </div>
  );
}
