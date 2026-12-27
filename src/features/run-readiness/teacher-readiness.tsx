"use client";
import { useState } from "react";
import Link from "next/link";
import type { RunReadiness } from "@/server/run-readiness/service";
import { PosttestSchedule } from "@/features/assessment/components/posttest-schedule";

const checks: Record<string, [string, string]> = {
  RUN: [
    "Pelaksanaan kegiatan",
    "Minta pengelola menyiapkan pelaksanaan kegiatan.",
  ],
  CLASSES: [
    "Kelas dan akun guru",
    "Minta pengelola memeriksa kelas dan akun guru.",
  ],
  PRE: [
    "Soal dan jadwal pretest",
    "Minta pengelola melengkapi soal dan jadwal pretest.",
  ],
  POST: [
    "Soal dan jadwal posttest",
    "Minta pengelola melengkapi soal dan jadwal posttest.",
  ],
  PAIR: [
    "Kesesuaian pretest dan posttest",
    "Pengelola perlu memeriksa kesesuaian kedua tes.",
  ],
  ORDER: [
    "Urutan jadwal kegiatan",
    "Pengelola perlu menyesuaikan urutan pretest, belajar, dan posttest.",
  ],
  LEARNING: [
    "Kegiatan belajar",
    "Minta pengelola melengkapi kegiatan belajar.",
  ],
  MATERIAL_INDEX: [
    "Bahan bacaan",
    "Minta pengelola menyiapkan bahan bacaan untuk kegiatan ini.",
  ],
  DIALOGUE: [
    "Percakapan belajar",
    "Minta pengelola melengkapi panduan percakapan belajar.",
  ],
  FULL_LEARNING: [
    "Seluruh tahapan belajar",
    "Belum semua tahapan belajar tersedia. Koordinasikan kegiatan dengan pengelola.",
  ],
  PROTOCOL: [
    "Panduan pelaksanaan",
    "Minta pengelola memeriksa panduan pelaksanaan yang digunakan.",
  ],
  RESEARCH_APPROVAL: [
    "Penggunaan untuk penelitian",
    "Pengelola perlu menyelesaikan persiapan sebelum digunakan untuk penelitian.",
  ],
};
const time = (value: string) =>
  new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
export function TeacherReadiness({ data }: { data: RunReadiness }) {
  const [selected, setSelected] = useState(data.reports[0]?.id ?? "");
  const run = data.reports.find((r) => r.id === selected) ?? data.reports[0];
  const pending =
    run?.requirements.filter((requirement) => !requirement.ready) ?? [];
  const readyCount = (run?.requirements.length ?? 0) - pending.length;
  return (
    <>
      <section className="dash-panel teacher-readiness-header">
        <p className="eyebrow">Persiapan kelas</p>
        <h1>Kegiatan &amp; Kesiapan</h1>
        <p className="teacher-readiness-intro">
          Periksa persiapan kegiatan, lihat jadwal dari Peneliti, lalu buka
          akses posttest untuk kelas Anda.
        </p>
        <div className="teacher-readiness-toolbar">
          {data.reports.length > 1 ? (
            <label className="readiness-select">
              Pilih kegiatan
              <select
                value={run?.id ?? ""}
                onChange={(e) => setSelected(e.target.value)}
              >
                {data.reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code}
                  </option>
                ))}
              </select>
            </label>
          ) : run ? (
            <div className="teacher-readiness-current">
              <span>Kegiatan kelas Anda</span>
              <strong>{run.code}</strong>
            </div>
          ) : (
            <p>
              Belum ada kegiatan untuk kelas Anda. Hubungi pengelola untuk
              menyiapkannya.
            </p>
          )}
          <button
            className="dash-button"
            onClick={() => window.location.reload()}
          >
            Perbarui status
          </button>
        </div>
        <p className="teacher-readiness-updated">
          Terakhir diperiksa: {time(data.checkedAt)} WIB.
        </p>
      </section>
      {run && (
        <>
          <section className="dash-panel teacher-readiness-preparation">
            <div className="teacher-readiness-heading">
              <div>
                <p className="eyebrow">Kesiapan kegiatan</p>
                <h2>Persiapan {run.code}</h2>
              </div>
              <span
                className={`teacher-readiness-badge ${pending.length ? "is-pending" : "is-ready"}`}
              >
                {run.requirements.length === 0
                  ? "Belum diperiksa"
                  : pending.length
                    ? `${pending.length} perlu disiapkan`
                    : "Persiapan lengkap"}
              </span>
            </div>
            <p className="teacher-readiness-description">
              {readyCount} dari {run.requirements.length} pemeriksaan siap.
              Status ini menunjukkan kelengkapan persiapan, bukan bahwa akses
              tes sudah dibuka.
            </p>
            {pending.length > 0 ? (
              <div className="teacher-readiness-attention">
                <h3>Perlu perhatian pengelola</h3>
                <p>
                  Koordinasikan hal berikut dengan Peneliti atau pengelola
                  sebelum pelaksanaan.
                </p>
                <ul>
                  {pending.slice(0, 3).map((requirement) => (
                    <li key={requirement.code}>
                      <strong>
                        {checks[requirement.code]?.[0] ?? "Persiapan tambahan"}
                      </strong>
                      <p>
                        {checks[requirement.code]?.[1] ??
                          "Hubungi pengelola untuk memeriksa persiapan ini."}
                      </p>
                    </li>
                  ))}
                </ul>
                {pending.length > 3 && (
                  <p>
                    {pending.length - 3} hal lainnya perlu disiapkan. Buka semua
                    pemeriksaan di bawah untuk melihat rinciannya.
                  </p>
                )}
              </div>
            ) : run.requirements.length > 0 ? (
              <p className="teacher-readiness-success">
                Seluruh pemeriksaan persiapan sudah terpenuhi. Siswa tetap
                mengikuti jadwal akses dan ketentuan peserta.
              </p>
            ) : (
              <p>Hasil pemeriksaan persiapan belum tersedia.</p>
            )}
            {run.requirements.length > 0 && (
              <details className="teacher-readiness-details" key={run.id}>
                <summary>
                  Lihat semua pemeriksaan ({run.requirements.length})
                </summary>
                <div
                  className="class-table-wrap"
                  role="region"
                  aria-label="Rincian kesiapan kegiatan"
                  tabIndex={0}
                >
                  <table className="class-table teacher-readiness-table">
                    <caption className="sr-only">
                      Seluruh pemeriksaan persiapan kegiatan
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Persiapan</th>
                        <th scope="col">Status</th>
                        <th scope="col">Tindak lanjut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {run.requirements.map((requirement) => (
                        <tr key={requirement.code}>
                          <th scope="row">
                            {checks[requirement.code]?.[0] ??
                              "Persiapan tambahan"}
                          </th>
                          <td>
                            <span
                              className={`teacher-readiness-badge ${requirement.ready ? "is-ready" : "is-pending"}`}
                            >
                              {requirement.ready ? "Siap" : "Perlu disiapkan"}
                            </span>
                          </td>
                          <td>
                            {requirement.ready
                              ? "Sudah terpenuhi"
                              : (checks[requirement.code]?.[1] ??
                                "Hubungi pengelola untuk memeriksa persiapan ini.")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>
          <section className="dash-panel">
            <h2>Jadwal kegiatan</h2>
            {(["pre", "post"] as const).map((phase) => {
              const c = run[phase];
              return (
                <div key={phase}>
                  <h3>
                    {phase === "pre"
                      ? "Pretest (tes awal)"
                      : "Posttest (tes akhir)"}
                  </h3>
                  {c ? (
                    <p>
                      {time(c.opensAt)} — {time(c.closesAt)} WIB. Waktu
                      pengerjaan: {c.durationSeconds / 60} menit per siswa.
                    </p>
                  ) : (
                    <p>Soal dan jadwal belum tersedia.</p>
                  )}
                </div>
              );
            })}
            <p>
              Jadwal di atas adalah rentang waktu dari pengelola. Atur akses
              posttest tiap kelas di bawah. Hubungi pengelola jika jadwal perlu
              diganti.
            </p>
            {run.learning && (
              <p>
                Kegiatan belajar: {time(run.learning.opensAt)} —{" "}
                {time(run.learning.closesAt)} WIB. Kegiatan belajar juga
                dibatasi oleh waktu pembukaan posttest dari pengelola.
              </p>
            )}
          </section>
        </>
      )}
      <section className="dash-panel">
        <h2>Siapa yang dapat mengikuti posttest?</h2>
        <p>
          Peserta adalah siswa yang terdaftar di kelas dan sudah menyelesaikan
          pretest, baik dikumpulkan sendiri maupun berakhir karena waktu habis.
          Tidak ada pemilihan siswa satu per satu di halaman ini.
        </p>
        <p>
          Guru membuka akses per kelas. Siswa dapat mulai dalam jadwal yang
          dibuka jika persiapan tes sudah siap. Kegiatan belajar yang belum
          selesai tidak menghalangi posttest. Untuk mengubah daftar anggota
          kelas, hubungi pengelola.
        </p>
        <Link className="dash-button" href="/guru/hasil">
          Lihat hasil dan prasyarat siswa
        </Link>
      </section>
      <PosttestSchedule />
    </>
  );
}
