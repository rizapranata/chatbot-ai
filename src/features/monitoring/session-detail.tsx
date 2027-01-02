import { conceptNames } from "@/features/assessment/contracts";
import { stageLabels } from "@/features/learning/contracts";
import type { Participant } from "@/server/monitoring/service";
import { TestSummary } from "./test-summary";

export type ParticipantName = {
  code: string;
  name: string | null;
  username: string;
};
export function participantLabel(
  person: ParticipantName | undefined,
  index: number,
) {
  return person
    ? person.name
      ? `${person.name} (${person.username})`
      : person.username
    : `Peserta ${index + 1}`;
}
export function monitoringTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Waktu belum tersedia"
    : `${new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(date)} WIB`;
}
const noteLabels: Record<string, string> = {
  TECHNICAL: "Bantuan teknis",
  INCIDENT: "Insiden",
  CONCEPT_ASSISTANCE: "Bantuan konsep",
};
export function learningStatus(learning: Participant["learning"]) {
  return !learning
    ? "Belum mulai"
    : learning.state.status === "COMPLETED"
      ? "Selesai"
      : learning.state.status === "BLOCKED"
        ? "Pembelajaran terhenti"
        : "Sedang belajar";
}
export function SessionDetail({
  participant: p,
  label,
}: {
  participant: Participant;
  label: string;
}) {
  const learning = p.learning;
  const active = learning?.plan[learning.state.conceptIndex];
  const status = learningStatus(learning);
  return (
    <div className="monitoring-session">
      <h3>Pembelajaran {label}</h3>
      <dl className="monitoring-facts">
        <div>
          <dt>Status belajar</dt>
          <dd>{status}</dd>
        </div>
        <div>
          <dt>Materi saat ini</dt>
          <dd>
            {learning?.state.status === "COMPLETED"
              ? "Semua materi selesai"
              : active
                ? conceptNames[active.concept]
                : "Belum tersedia"}
          </dd>
        </div>
        <div>
          <dt>Tahap saat ini</dt>
          <dd>
            {learning?.state.status === "COMPLETED"
              ? "Selesai"
              : learning
                ? stageLabels[learning.state.stage]
                : "Belum mulai"}
          </dd>
        </div>
        <div>
          <dt>Pembaruan belajar terakhir</dt>
          <dd>
            {learning
              ? monitoringTime(learning.updated_at)
              : "Belum ada aktivitas belajar"}
          </dd>
        </div>
      </dl>
      <details className="monitoring-assessments" open>
        <summary>Hasil pretest dan posttest</summary>
        <p className="monitoring-section-help">Bandingkan pemahaman konsep sebelum dan sesudah pembelajaran.</p>
        <div className="monitoring-test-grid">
          <section className="monitoring-test-card">
            <header><span className="monitoring-step">01</span><div><h4>Pretest</h4><p>Sebelum pembelajaran</p></div></header>
            <TestSummary test={p.tests.find((t) => t.phase === "PRE")} />
          </section>
          <section className="monitoring-test-card monitoring-test-card-post">
            <header><span className="monitoring-step">02</span><div><h4>Posttest</h4><p>Sesudah pembelajaran</p></div></header>
            <TestSummary test={p.tests.find((t) => t.phase === "POST")} />
          </section>
        </div>
      </details>
      <section className="monitoring-detail-section" aria-label="Riwayat percakapan">
        <header className="monitoring-section-heading">
          <div><h4>Percakapan dengan FluBot <span className="monitoring-count">{p.turns.length}</span></h4>
          <p className="monitoring-section-help">Tinjau pertanyaan peserta dan respons FluBot dalam setiap percakapan.</p></div>
        </header>
        {!p.turns.length ? (
          <p className="monitoring-empty">Belum ada percakapan dengan FluBot.</p>
        ) : (
          <ol className="monitoring-conversations" tabIndex={0} aria-label="Daftar percakapan, gulir untuk membaca lainnya">
            {p.turns.map((t, index) => (
              <li key={t.id}>
                <div className="monitoring-turn-heading"><strong>Percakapan {index + 1}</strong><time dateTime={t.created_at}>{monitoringTime(t.created_at)}</time></div>
                <div className="monitoring-chat-message monitoring-chat-student">
                  <span className="monitoring-avatar" aria-hidden="true">P</span>
                  <div><strong>Peserta</strong><p className="monitoring-message">{t.message}</p></div>
                </div>
                <div className="monitoring-chat-message monitoring-chat-bot">
                  <span className="monitoring-avatar" aria-hidden="true">F</span>
                  <div><strong>FluBot</strong><p className="monitoring-message">{t.reply ?? "Belum ada balasan."}</p></div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="monitoring-detail-section" aria-label="Catatan pendampingan">
        <header className="monitoring-section-heading"><h4>Catatan pendampingan <span className="monitoring-count">{p.notes.length}</span></h4></header>
        {!p.notes.length ? (
          <p className="monitoring-empty">Belum ada catatan pendampingan.</p>
        ) : (
          <ul className="monitoring-notes">
            {p.notes.map((n) => (
              <li key={n.id}>
                <div className="monitoring-turn-heading"><strong className="monitoring-note-kind">{noteLabels[n.kind] ?? "Catatan"}</strong><time dateTime={n.created_at}>{monitoringTime(n.created_at)}</time></div>
                <p className="monitoring-message">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
