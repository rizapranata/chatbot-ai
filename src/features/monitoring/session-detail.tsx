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
      <details>
        <summary>Hasil pretest dan posttest</summary>
        <h4>Pretest</h4>
        <TestSummary test={p.tests.find((t) => t.phase === "PRE")} />
        <h4>Posttest</h4>
        <TestSummary test={p.tests.find((t) => t.phase === "POST")} />
      </details>
      <h4>Percakapan dengan FluBot ({p.turns.length})</h4>
      {!p.turns.length ? (
        <p className="dash-muted">Belum ada percakapan dengan FluBot.</p>
      ) : (
        <ol className="monitoring-conversations">
          {p.turns.map((t) => (
            <li key={t.id}>
              <p className="dash-muted">{monitoringTime(t.created_at)}</p>
              <p>
                <strong>Peserta</strong>
              </p>
              <p className="monitoring-message">{t.message}</p>
              <p>
                <strong>FluBot</strong>
              </p>
              <p className="monitoring-message">
                {t.reply ?? "Belum ada balasan."}
              </p>
            </li>
          ))}
        </ol>
      )}
      <h4>Catatan pendampingan</h4>
      {!p.notes.length ? (
        <p className="dash-muted">Belum ada catatan pendampingan.</p>
      ) : (
        <ul className="monitoring-notes">
          {p.notes.map((n) => (
            <li key={n.id}>
              <p>
                <strong>{noteLabels[n.kind] ?? "Catatan"}</strong> ·{" "}
                {monitoringTime(n.created_at)}
              </p>
              <p className="monitoring-message">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
