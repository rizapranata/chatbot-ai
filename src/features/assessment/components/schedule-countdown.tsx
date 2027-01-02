import type { AssessmentEntry } from "../contracts";
import { assessmentSchedule } from "../schedule-countdown";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta",
});
export function ScheduleTime({ value }: { value?: string | null }) {
  return value && Number.isFinite(Date.parse(value))
    ? <time dateTime={value}>{dateFormat.format(new Date(value))} WIB</time>
    : <span>Belum ditentukan</span>;
}
export function AssessmentSchedules({ entries, selectedKey, now, onSelect }: {
  entries: AssessmentEntry[]; selectedKey: string; now: number;
  onSelect: (key: string) => void;
}) {
  return <section className="assessment-schedules" aria-label="Jadwal diagnosis dan tes setiap kelas">
    <h2>Jadwal kelasmu</h2>
    <div className="assessment-schedule-grid">
      {entries.map(entry => {
        const key = `${entry.enrollmentId}:${entry.phase}`;
        const schedule = assessmentSchedule(entry, now);
        return <article className={`assessment-schedule-card${selectedKey === key ? " is-selected" : ""}`} key={key}>
          <p className="eyebrow">{entry.phase === "PRE" ? "Diagnosis awal" : "Posttest"}</p>
          <h3>{entry.classCode}</h3><p className="assessment-schedule-run">{entry.runCode}</p>
          <p className={`assessment-schedule-state is-${schedule.state}`} role={schedule.state === "upcoming" ? "timer" : "status"} aria-live="off">{schedule.label}</p>
          <dl><div><dt>Mulai</dt><dd><ScheduleTime value={entry.opensAt} /></dd></div>
            <div><dt>Selesai</dt><dd><ScheduleTime value={entry.closesAt} /></dd></div></dl>
          {entry.phase === "POST" && entry.released === false && schedule.state === "upcoming" && <p className="assessment-schedule-note">Sesuai jadwal rencana; akses menunggu pembukaan guru.</p>}
          {schedule.state === "open" && !entry.ready && <p className="assessment-schedule-note">{entry.reason}</p>}
          <button type="button" className="dash-button" aria-pressed={selectedKey === key}
            onClick={() => onSelect(key)}>{selectedKey === key ? "Dipilih" : "Pilih tes"}</button>
        </article>;
      })}
    </div>
  </section>;
}
