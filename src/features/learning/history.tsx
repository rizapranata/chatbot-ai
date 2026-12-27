import Link from "next/link";
import type { LearningHistoryEntry } from "@/server/services/learning-history";
import { stageLabels } from "./contracts";

const statusLabels: Record<string, string> = {
  OPEN: "Sedang dikerjakan",
  SUBMITTED: "Dikumpulkan",
  TIMED_OUT: "Waktu habis",
  IN_PROGRESS: "Sedang berlangsung",
  COMPLETED: "Selesai",
  BLOCKED: "Terhenti",
};
const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export function LearningHistory({
  entries,
}: {
  entries: LearningHistoryEntry[];
}) {
  return (
    <>
      <p className="eyebrow">Perjalanan belajar</p>
      <h1>Riwayat belajar</h1>
      <p className="dash-intro">
        Pretest, sesi belajar, dan posttest yang sudah kamu mulai, diurutkan
        dari aktivitas terbaru. Waktu ditampilkan dalam WIB.
      </p>
      <section className="dash-panel" aria-label="Aktivitas belajar tersimpan">
        {!entries.length ? (
          <div className="empty-state">
            <h2>Belum ada aktivitas belajar</h2>
            <p>
              Riwayat akan muncul setelah kamu memulai tes atau sesi belajar.
            </p>
            <Link className="dash-button primary" href="/siswa/tes">
              Buka diagnosis &amp; tes
            </Link>
          </div>
        ) : (
          <div className="dash-grid">
            {entries.map((entry) => (
              <article className="membership" key={`${entry.kind}-${entry.id}`}>
                <h2>
                  {entry.kind === "PRE"
                    ? "Pretest"
                    : entry.kind === "POST"
                      ? "Posttest"
                      : "Sesi belajar"}
                </h2>
                <p className="dash-muted">
                  {entry.class_label} · Pelaksanaan: {entry.run_code}
                </p>
                <span className="dash-badge">
                  {statusLabels[entry.status] ?? "Status belum diketahui"}
                </span>{" "}
                {entry.fixture && (
                  <span className="dash-badge gray">Latihan development</span>
                )}
                <dl>
                  <dt>Dimulai</dt>
                  <dd>
                    <time dateTime={entry.started_at.toISOString()}>
                      {dateFormat.format(entry.started_at)}
                    </time>
                  </dd>
                  <dt>Aktivitas terakhir</dt>
                  <dd>
                    <time dateTime={entry.updated_at.toISOString()}>
                      {dateFormat.format(entry.updated_at)}
                    </time>
                  </dd>
                  {entry.kind === "LEARNING" && entry.stage && (
                    <>
                      <dt>Tahap terakhir</dt>
                      <dd>{stageLabels[entry.stage] ?? "Belum tersedia"}</dd>
                    </>
                  )}
                </dl>
                <Link
                  className="dash-button"
                  href={
                    entry.kind === "LEARNING" ? "/siswa/belajar" : "/siswa/tes"
                  }
                >
                  {entry.kind === "LEARNING"
                    ? "Buka ruang belajar"
                    : "Buka diagnosis & tes"}
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
