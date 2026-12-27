import { canManageResearch } from "@/features/auth/capabilities";
import Link from "next/link";
import { LearningPlan } from "@/features/assessment/components/learning-plan";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { getDatabase } from "@/server/db";
import { readDashboard } from "@/server/services/dashboard";
import { ConceptCards } from "@/features/learning/components/concept-cards";
import { roleHome, type Role } from "./contracts";

export async function RolePage({ role }: { role: Role }) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (role === "RESEARCHER" ? !canManageResearch(identity.role) : identity.role !== role) redirect(roleHome[identity.role]);
  const data = await readDashboard(getDatabase(), identity);
  return (
    <>
      <p className="eyebrow">
        {identity.role === "STUDENT"
          ? "Beranda siswa"
          : identity.role === "TEACHER"
            ? "Ringkasan guru"
            : identity.role === "ADMIN" ? "Ringkasan Admin" : "Ringkasan peneliti"}
      </p>
      <h1>
        {identity.role === "STUDENT"
          ? `Halo, ${identity.username}. Siap menemukan sesuatu?`
          : identity.role === "TEACHER"
            ? "Kenali perjalanan kelas Anda."
            : "Pantau cakupan penelitian."}
      </h1>
      <p className="dash-intro">
        {identity.role === "STUDENT"
          ? "Perjalanan kecil untuk memahami mengapa fluida berperilaku seperti yang kita amati."
          : identity.role === "TEACHER"
            ? "Ringkasan ini hanya memuat kelas yang menjadi tanggung jawab Anda."
            : "Ringkasan seluruh kelas dan pelaksanaan pada database penelitian yang diizinkan."}
      </p>
      {data.role === "STUDENT" ? (
        <>
          <section id="diagnosis" className="dash-hero">
            <div>
              <p className="eyebrow">Langkah berikutnya</p>
              <h2>
                {data.plans.length
                  ? "Lanjutkan perjalanan konsepmu"
                  : "Mulai dari apa yang kamu pikirkan"}
              </h2>
              <p>
                Diagnosis awal mengajakmu memilih jawaban, alasan, dan
                keyakinan. Ketersediaan tes mengikuti instrumen dan jadwal yang
                disiapkan pengelola.
              </p>
              <Link className="dash-button primary" href="/siswa/tes">
                {data.plans.length
                  ? "Lihat tes & rencana kegiatan"
                  : "Mulai diagnosis awal"}
              </Link>
              <small>
                Durasi dan ketersediaan tes diperiksa server sebelum dimulai.
              </small>
            </div>
            <div className="fluid-art" aria-hidden="true">
              <div className="vessel" />
              <div className="vessel" />
              <div className="vessel" />
            </div>
          </section>
          {data.plans.map((plan) => (
            <LearningPlan key={plan.attemptId} entries={plan.entries} />
          ))}
          <div
            className="journey-timeline"
            aria-label="Urutan perjalanan belajar, bukan persentase penyelesaian"
          >
            <div className="on">
              <small>01 · DIAGNOSIS</small>
              <strong>
                {data.plans.length
                  ? "Pretest dikumpulkan"
                  : "Kenali pemahaman awal"}
              </strong>
            </div>
            <div>
              <small>02 · BELAJAR</small>
              <strong>Progres belum tersedia</strong>
            </div>
            <div>
              <small>03 · REFLEKSI HASIL</small>
              <strong>Posttest</strong>
            </div>
          </div>
          <section id="konsep" className="concept-section">
            <div className="section-title">
              <h2>Tiga konsep, satu perjalanan</h2>
              <Link href="/siswa/riwayat">Riwayat belajar</Link>
            </div>
            <ConceptCards overview={data.concepts} />
          </section>
          <section id="perjalanan" className="dash-panel">
            <p className="eyebrow">Perjalanan saya</p>
            <h2>Kelas & progres pribadi</h2>
            {!data.memberships.length ? (
              <p className="empty-state">
                Belum ada kelas yang ditetapkan untuk Anda. Hubungi pengelola;
                tidak ada kegiatan yang dimulai.
              </p>
            ) : (
              <div className="dash-grid">
                {data.memberships.map((m) => (
                  <article className="membership" key={m.id}>
                    <h3>{m.classCode}</h3>
                    <p className="dash-muted">Pelaksanaan: {m.runCode}</p>
                    {m.fixture && (
                      <span className="dash-badge">Fixture development</span>
                    )}
                    <dl>
                      <dt>Sesi partisipasi</dt>
                      <dd>
                        {m.endedAt
                          ? "Sesi berakhir"
                          : m.startedAt
                            ? "Sesi dimulai"
                            : "Belum dimulai"}
                      </dd>
                      <dt>Progres belajar</dt>
                      <dd>Belum tersedia</dd>
                    </dl>
                    <p className="dash-muted">
                      Persentase belum dapat dihitung karena data kegiatan
                      belajar belum tersedia.
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {data.role === "TEACHER" ? (
            <section className="dash-panel">
              <h2>Kelola kegiatan kelas</h2>
              <p>
                Periksa kesiapan kegiatan dan atur jadwal posttest. Untuk
                melihat hasil setiap siswa, buka Hasil &amp; Peserta lalu pilih
                kelas.
              </p>
              <Link className="dash-button" href="/guru/konfigurasi">
                Kegiatan &amp; Kesiapan
              </Link>{" "}
              <Link className="dash-button primary" href="/guru/hasil">
                Hasil &amp; Peserta
              </Link>
            </section>
          ) : (
            <section className="dash-panel">
              <h2>Pemantauan penelitian</h2>
              <p>
                Buka halaman sesuai kebutuhan untuk melihat peserta, meninjau
                sesi, atau mengatur pelaksanaan.
              </p>
              <Link className="dash-button" href="/peneliti/hasil">
                Hasil &amp; ekspor
              </Link>{" "}
              <Link className="dash-button" href="/peneliti/kelas">
                Kelas &amp; peserta
              </Link>{" "}
              <Link className="dash-button" href="/peneliti/jadwal">
                Jadwal
              </Link>
            </section>
          )}
          <dl className="dash-stats">
            <div>
              <dt>Kelas dalam cakupan</dt>
              <dd>{data.classrooms.length}</dd>
            </div>
            <div>
              <dt>Siswa terdaftar unik</dt>
              <dd>{data.participantCount}</dd>
            </div>
            {canManageResearch(data.role) && (
              <div>
                <dt>Pelaksanaan penelitian</dt>
                <dd>{data.runs.length}</dd>
              </div>
            )}
          </dl>
          <section id="kelas" className="dash-panel class-manager">
            <p className="eyebrow">Cakupan akses</p>
            <h2>{data.role === "TEACHER" ? "Kelas Anda" : "Seluruh kelas"}</h2>
            {!data.classrooms.length ? (
              <p className="empty-state">
                Belum ada kelas dalam cakupan akses Anda. Penempatan kelas
                dilakukan oleh pengelola.
              </p>
            ) : data.role === "TEACHER" ? (
              <>
                <p className="class-table-hint">Geser tabel ke samping untuk melihat semua kolom.</p>
                <div className="class-table-wrap" role="region" aria-label="Tabel ringkasan kelas" tabIndex={0}>
                  <table className="class-table class-list-table">
                    <caption className="sr-only">Ringkasan kelas dan jumlah peserta dalam cakupan guru</caption>
                    <thead>
                      <tr>
                        <th scope="col">No.</th>
                        <th scope="col">Kelas</th>
                        <th scope="col">Pelaksanaan</th>
                        <th scope="col">Peserta</th>
                        <th scope="col">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.classrooms.map((c, index) => (
                        <tr key={c.id}>
                          <td className="class-row-number">{index + 1}</td>
                          <th scope="row">
                            {c.code}
                            {c.fixture && <small className="class-list-period">Fixture development</small>}
                          </th>
                          <td>{c.runCode}</td>
                          <td>{c.participants} siswa</td>
                          <td>
                            <Link className="class-list-detail" href={`/guru/kelas/${c.id}`}>
                              Lihat detail<span className="sr-only"> {c.code}</span><span aria-hidden="true"> →</span>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="class-table-summary">Progres dan hasil tes tersedia di menu Hasil &amp; Peserta.</p>
              </>
            ) : (
              <div className="dash-grid">
                {data.classrooms.map((c) => (
                  <article className="membership" key={c.id}>
                    <h3>{c.code}</h3>
                    <Link
                      href={`${data.role === "TEACHER" ? "/guru" : "/peneliti"}/kelas/${c.id}`}
                    >
                      Lihat detail kelas
                    </Link>
                    <p>{c.participants} peserta terdaftar</p>
                    <p className="dash-muted">Pelaksanaan: {c.runCode}</p>
                    {c.fixture && (
                      <span className="dash-badge">Fixture development</span>
                    )}
                    <p className="dash-muted">
                      Progres, hasil tes, dan ekspor tersedia di panel
                      monitoring.
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
          {canManageResearch(data.role) && (
            <section className="dash-panel">
              <h2>Pelaksanaan penelitian</h2>
              {!data.runs.length ? (
                <p className="empty-state">Belum ada pelaksanaan penelitian.</p>
              ) : (
                <ul className="run-list">
                  {data.runs.map((r) => (
                    <li key={r.id}>
                      <strong>{r.code}</strong>
                      <span className="dash-badge">
                        {r.status === "DRAFT"
                          ? "Draf · belum aktif"
                          : "Status perlu ditinjau"}
                      </span>
                      {r.fixture && <small>Fixture development</small>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="dash-muted">
                Aktivasi tetap diblokir sampai bahan dan konfigurasi wajib
                tersedia.
              </p>
            </section>
          )}
        </>
      )}
    </>
  );
}
