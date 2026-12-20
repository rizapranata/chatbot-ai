"use client";
import { useState } from "react";
import Link from "next/link";
import type { RunReadiness } from "@/server/run-readiness/service";
import { PosttestSchedule } from "@/features/assessment/components/posttest-schedule";

const checks: Record<string, [string, string]> = {
  RUN: ["Pelaksanaan kegiatan", "Minta pengelola menyiapkan pelaksanaan kegiatan."],
  CLASSES: ["Kelas dan akun guru", "Minta pengelola memeriksa kelas dan akun guru."],
  PRE: ["Soal dan jadwal pretest", "Minta pengelola melengkapi soal dan jadwal pretest."],
  POST: ["Soal dan jadwal posttest", "Minta pengelola melengkapi soal dan jadwal posttest."],
  PAIR: ["Kesesuaian pretest dan posttest", "Pengelola perlu memeriksa kesesuaian kedua tes."],
  ORDER: ["Urutan jadwal kegiatan", "Pengelola perlu menyesuaikan urutan pretest, belajar, dan posttest."],
  LEARNING: ["Kegiatan belajar", "Minta pengelola melengkapi kegiatan belajar."],
  MATERIAL_INDEX: ["Bahan bacaan", "Minta pengelola menyiapkan bahan bacaan untuk kegiatan ini."],
  DIALOGUE: ["Percakapan belajar", "Minta pengelola melengkapi panduan percakapan belajar."],
  FULL_LEARNING: ["Seluruh tahapan belajar", "Belum semua tahapan belajar tersedia. Koordinasikan kegiatan dengan pengelola."],
  PROTOCOL: ["Panduan pelaksanaan", "Minta pengelola memeriksa panduan pelaksanaan yang digunakan."],
  RESEARCH_APPROVAL: ["Penggunaan untuk penelitian", "Pengelola perlu menyelesaikan persiapan sebelum digunakan untuk penelitian."],
};
const time = (value: string) => new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
export function TeacherReadiness({ data }: { data: RunReadiness }) {
  const [selected, setSelected] = useState(data.reports[0]?.id ?? "");
  const run = data.reports.find(r => r.id === selected);
  return <>
    <section className="dash-panel">
      <h1>Kegiatan &amp; Kesiapan</h1>
      <p>Lihat persiapan kegiatan kelas di sini. Jika ada yang belum siap, hubungi pengelola. Setelah soal dan jadwal tersedia, Anda dapat mengatur waktu akses posttest pada bagian bawah halaman.</p>
      <p>Terakhir diperiksa: {time(data.checkedAt)} WIB.</p>
      <button className="dash-button" onClick={() => window.location.reload()}>Perbarui status</button>
      <label className="readiness-select">Pilih kegiatan<select value={selected} onChange={e => setSelected(e.target.value)}>{data.reports.map(r => <option key={r.id} value={r.id}>{r.code}</option>)}</select></label>
      {!run && <p>Belum ada kegiatan untuk kelas Anda. Hubungi pengelola untuk menyiapkannya.</p>}
    </section>
    {run && <>
      <section className="dash-panel"><h2>Persiapan {run.code}</h2><p>Status siap menunjukkan persiapan sudah tersedia. Siswa tetap mengikuti waktu akses dan ketentuan peserta.</p><ul>{run.requirements.map(r => <li key={r.code} className="readiness-item"><strong>{checks[r.code]?.[0] ?? "Persiapan tambahan"} · {r.ready ? "Siap" : "Perlu disiapkan"}</strong>{!r.ready && <p>{checks[r.code]?.[1] ?? "Hubungi pengelola untuk memeriksa persiapan ini."}</p>}</li>)}</ul></section>
      <section className="dash-panel"><h2>Jadwal kegiatan</h2>{(["pre", "post"] as const).map(phase => { const c = run[phase]; return <div key={phase}><h3>{phase === "pre" ? "Pretest (tes awal)" : "Posttest (tes akhir)"}</h3>{c ? <p>{time(c.opensAt)} — {time(c.closesAt)} WIB. Waktu pengerjaan: {c.durationSeconds / 60} menit per siswa.</p> : <p>Soal dan jadwal belum tersedia.</p>}</div>; })}<p>Jadwal di atas adalah rentang waktu dari pengelola. Atur akses posttest tiap kelas di bawah. Hubungi pengelola jika jadwal perlu diganti.</p>{run.learning && <p>Kegiatan belajar: {time(run.learning.opensAt)} — {time(run.learning.closesAt)} WIB. Kegiatan belajar juga dibatasi oleh waktu pembukaan posttest dari pengelola.</p>}</section>
    </>}
    <section className="dash-panel"><h2>Siapa yang dapat mengikuti posttest?</h2><p>Peserta adalah siswa yang terdaftar di kelas dan sudah menyelesaikan pretest, baik dikumpulkan sendiri maupun berakhir karena waktu habis. Tidak ada pemilihan siswa satu per satu di halaman ini.</p><p>Guru membuka akses per kelas. Siswa dapat mulai dalam jadwal yang dibuka jika persiapan tes sudah siap. Kegiatan belajar atau video yang belum selesai tidak menghalangi posttest. Untuk mengubah daftar anggota kelas, hubungi pengelola.</p><Link className="dash-button" href="/guru/hasil">Lihat hasil dan prasyarat siswa</Link></section>
    <PosttestSchedule />
  </>;
}
