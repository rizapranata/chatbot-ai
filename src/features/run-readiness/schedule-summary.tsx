import type { RunReadiness } from "../../server/run-readiness/service";
const time = (v: string) => new Date(v).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"});
export function ClassScheduleSummary({classes}: {classes:RunReadiness["reports"][number]["classes"]}) {
  return <>{classes.map(c => <article key={c.id}><h3>{c.code}</h3>
    {!c.schedule ? <p>Belum dijadwalkan.</p> : <>
      <p>{c.ready ? "Jadwal dan konfigurasi siap" : "Jadwal atau konfigurasi belum lengkap"}</p>
      {[{label:"PRE",opensAt:c.schedule.pre_opens,closesAt:c.schedule.pre_closes},
        ...(c.schedule.meeting_windows ?? [{opensAt:c.schedule.learning_opens,closesAt:c.schedule.learning_closes}]).map((w,i) => ({label:`Pertemuan ${i+1}`,...w})),
        {label:"POST rencana",opensAt:c.schedule.post_opens,closesAt:c.schedule.post_closes}].map(w => <p key={w.label}>{w.label}: {w.opensAt && w.closesAt ? `${time(w.opensAt)} – ${time(w.closesAt)} WIB` : "Belum tersedia"}</p>)}
    </>}
  </article>)}</>;
}
