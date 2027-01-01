"use client";
import { useState } from "react";
import type { Monitoring } from "@/server/monitoring/service";
import { learningStatus, type ParticipantName } from "./session-detail";
import { TestSummary, posttestPrerequisite } from "./test-summary";

type Row = Monitoring["participants"][number];
export function filterParticipants(participants: Row[], roster: ParticipantName[], search: string, filter: string) {
  const query = search.trim().toLocaleLowerCase("id-ID");
  return participants.filter(p => {
    const person = roster.find(r => r.code === p.code);
    const matches = !query || `${person?.name ?? ""} ${person?.username ?? ""}`.toLocaleLowerCase("id-ID").includes(query);
    const post = p.tests.find(t => t.phase === "POST");
    const pre = p.tests.find(t => t.phase === "PRE");
    return matches && (filter === "all" ||
      (filter === "pre" && (!pre || pre.status === "OPEN")) ||
      (filter === "post" && pre && pre.status !== "OPEN" && (!post || post.status === "OPEN")) ||
      (filter === "done" && post && post.status !== "OPEN"));
  }).sort((a, b) => {
    const label = (p: Row) => { const r = roster.find(r => r.code === p.code); return r?.name?.trim() || r?.username || ""; };
    return label(a).localeCompare(label(b), "id", { numeric: true });
  });
}

export function ParticipantResults({ participants, roster, busy, selected, researcher, onSelect }: {
  participants: Row[]; roster: ParticipantName[]; busy: boolean; selected: string;
  researcher: boolean; onSelect: (code: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const rows = filterParticipants(participants, roster, search, filter);
  return <section className="participant-results" aria-label="Hasil dan peserta">
    <div className="participant-summary">
      {[["Siswa", participants.length], ["Pretest selesai", participants.filter(p => p.tests.some(t => t.phase === "PRE" && t.status !== "OPEN")).length],
        ["Posttest selesai", participants.filter(p => p.tests.some(t => t.phase === "POST" && t.status !== "OPEN")).length]].map(([label, value]) =>
        <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
    </div>
    <div className="participant-filters">
      <label>Cari siswa<input type="search" placeholder="Nama siswa atau nama akun" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label>Status tes<select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">Semua siswa</option><option value="pre">Pretest belum selesai</option>
        <option value="post">Menunggu penyelesaian posttest</option><option value="done">Posttest selesai</option>
      </select></label>
    </div>
    <p role="status">Menampilkan {rows.length} dari {participants.length} siswa. Nama akun digunakan jika nama belum diisi.</p>
    <div className="participant-table-wrap" tabIndex={0} role="region" aria-label="Tabel hasil siswa, geser untuk melihat semua kolom">
      <table className="participant-table">
        <caption>Hasil tes dan progres belajar siswa</caption>
        <thead><tr><th scope="col">Nama siswa</th><th scope="col">Pretest</th><th scope="col">Posttest</th><th scope="col">Akses posttest</th><th scope="col">Kegiatan belajar</th><th scope="col">Detail</th></tr></thead>
        <tbody>{rows.map(p => {
          const person = roster.find(r => r.code === p.code);
          const name = person?.name?.trim() || person?.username || "Nama belum tersedia";
          return <tr key={p.code} className={selected === p.code ? "is-selected" : undefined}>
            <th scope="row"><strong>{name}</strong>{person?.name?.trim() && <small>@{person.username}</small>}
              {researcher && <small>{p.group === "EXPERIMENTAL" ? "Kelompok eksperimen" : "Kelompok kontrol"}</small>}</th>
            <td><TestSummary compact test={p.tests.find(t => t.phase === "PRE")} /></td>
            <td><TestSummary compact test={p.tests.find(t => t.phase === "POST")} /></td>
            <td><span className="participant-access">{posttestPrerequisite(p.tests)}</span></td>
            <td>{learningStatus(p.learning)}</td>
            <td><button className="dash-button" disabled={busy} aria-label={`Lihat detail ${name}`} aria-expanded={selected === p.code} onClick={() => onSelect(p.code)}>Lihat detail</button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!rows.length && <p>{participants.length ? "Tidak ada siswa yang sesuai pencarian atau filter." : "Belum ada siswa di kelas ini."}</p>}
  </section>;
}
