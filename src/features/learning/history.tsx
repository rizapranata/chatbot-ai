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
    <div className="student-history">
      <header className="student-history-heading">
        <p className="eyebrow">Riwayat belajar</p>
        <h1>Setiap alasan adalah bagian dari perjalanan.</h1>
        <p className="dash-intro">
          Tinjau kegiatan, hasil, dan catatan bantuan yang pernah kamu terima.
        </p>
      </header>
      <section className="dash-panel student-history-panel" aria-label="Aktivitas belajar tersimpan">
        <div className="student-history-scroll" role="region" aria-label="Tabel riwayat belajar" tabIndex={0}>
          <table className="student-history-table">
            <thead>
              <tr>
                <th scope="col">Kegiatan</th>
                <th scope="col">Status</th>
                <th scope="col">Catatan</th>
                <th scope="col"><span className="student-history-sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {!entries.length ? (
                <tr>
                  <td colSpan={4} className="student-history-empty">
                    <h2>Belum ada aktivitas belajar</h2>
                    <p>Riwayat akan muncul setelah kamu memulai tes atau sesi belajar.</p>
                    <Link className="dash-button" href="/siswa/tes">
                      Buka diagnosis &amp; tes
                    </Link>
                  </td>
                </tr>
              ) : entries.map((entry) => (
                <tr key={`${entry.kind}-${entry.id}`}>
                  <th scope="row">
                    {entry.kind === "PRE"
                      ? "Diagnosis awal"
                      : entry.kind === "POST"
                        ? "Posttest utama"
                        : "Sesi belajar"}
                    <span className="student-history-meta">
                      {entry.class_label} · {entry.run_code}
                    </span>
                    {entry.fixture && (
                      <span className="student-history-meta">Latihan development</span>
                    )}
                  </th>
                  <td>
                    <span className={`student-history-status ${
                      entry.status === "COMPLETED" || entry.status === "SUBMITTED"
                        ? "is-complete"
                        : entry.status === "OPEN" || entry.status === "IN_PROGRESS"
                          ? "is-active"
                          : ""
                    }`}>
                      {statusLabels[entry.status] ?? "Status belum diketahui"}
                    </span>
                  </td>
                  <td>
                    {entry.kind === "LEARNING"
                      ? entry.stage
                        ? `Tahap terakhir: ${stageLabels[entry.stage] ?? "Belum tersedia"}`
                        : "Kegiatan belajar tersimpan"
                      : entry.kind === "POST"
                        ? "Terpisah dari tindak lanjut"
                        : "Tes diagnosis awal · tiga tingkat"}
                    <span className="student-history-meta">
                      Dimulai: <time dateTime={entry.started_at.toISOString()}>
                        {dateFormat.format(entry.started_at)} WIB
                      </time>
                    </span>
                    <span className="student-history-meta">
                      Aktivitas terakhir: <time dateTime={entry.updated_at.toISOString()}>
                        {dateFormat.format(entry.updated_at)} WIB
                      </time>
                    </span>
                  </td>
                  <td className="student-history-action">
                    <Link
                      className={entry.kind === "LEARNING" ? "dash-button" : "student-history-link"}
                      href={entry.kind === "LEARNING"
                        ? `/siswa/belajar?session=${encodeURIComponent(entry.id)}`
                        : `/siswa/tes?attempt=${encodeURIComponent(entry.id)}`}
                      aria-label={`${entry.kind === "LEARNING" ? "Buka sesi belajar" : entry.kind === "PRE" ? "Lihat diagnosis awal" : "Lihat posttest"} · ${entry.class_label} · ${entry.run_code}`}
                    >
                      {entry.kind === "LEARNING" ? "Buka sesi" : "Lihat"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
