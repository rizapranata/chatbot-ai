"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { NavIcon } from "@/features/dashboard/nav-icon";
import type { RunReadiness } from "@/server/run-readiness/service";

type Report = RunReadiness["reports"][number];
const checks: Record<string, { label: string; action: string; href?: string }> = {
  RUN: { label: "Pelaksanaan kegiatan", action: "Siapkan kegiatan dan pilih bahan yang akan digunakan.", href: "/peneliti/jadwal" },
  CLASSES: { label: "Kelas dan akun guru", action: "Pastikan kelas memiliki guru aktif dan peserta yang sesuai.", href: "/peneliti/kelas" },
  PRE: { label: "Konfigurasi pretest", action: "Lengkapi pilihan soal, durasi, dan jadwal pretest.", href: "/peneliti/jadwal" },
  POST: { label: "Konfigurasi posttest", action: "Lengkapi pilihan soal, durasi, dan jadwal posttest.", href: "/peneliti/jadwal" },
  PAIR: { label: "Pasangan pretest dan posttest", action: "Koordinasikan pemeriksaan pasangan soal dengan operator." },
  ORDER: { label: "Urutan jadwal kelas", action: "Periksa urutan pretest, pertemuan belajar, dan posttest.", href: "/peneliti/jadwal" },
  LEARNING: { label: "Paket kegiatan belajar", action: "Pilih paket belajar yang sesuai atau siapkan paket bersama operator.", href: "/peneliti/jadwal" },
  MATERIAL_INDEX: { label: "Bahan pembelajaran", action: "Lengkapi bahan yang sudah ditinjau dan kaitkan ke kegiatan.", href: "/peneliti/materi" },
  DIALOGUE: { label: "Naskah dan rubrik FluBot", action: "Koordinasikan kelengkapan naskah, sumber, dan bukti review dengan operator." },
  FULL_LEARNING: { label: "Kelengkapan tahapan belajar", action: "Koordinasikan penyelesaian dan verifikasi seluruh tahapan dengan tim pengembang." },
  PROTOCOL: { label: "Panduan pelaksanaan", action: "Minta operator memeriksa versi panduan yang terikat pada kegiatan." },
  RESEARCH_APPROVAL: { label: "Kesiapan penggunaan penelitian", action: "Koordinasikan kelengkapan persetujuan dan pengujian alur dengan pengelola." },
};
const formatTime = (value: string) => new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
}).format(new Date(value));

function Status({ ready }: { ready: boolean }) {
  return <span className={`admin-readiness-badge ${ready ? "is-ready" : "is-pending"}`}>
    <span aria-hidden="true">{ready ? "✓" : "!"}</span>{ready ? "Terpenuhi" : "Perlu perhatian"}
  </span>;
}

export function AdminReadiness({ data, run, onSelect, children }: {
  data: RunReadiness; run?: Report; onSelect: (id: string) => void; children: ReactNode;
}) {
  const pending = run?.requirements.filter(r => !r.ready) ?? [];
  const total = run?.requirements.length ?? 0;
  const complete = total - pending.length;
  return <div className="admin-readiness">
    <section className="dash-panel admin-readiness-hero">
      <div className="admin-readiness-heading">
        <div><p className="admin-readiness-eyebrow">Pusat persiapan admin</p>
          <h1>Konfigurasi &amp; kesiapan</h1>
          <p>Pastikan soal, bahan belajar, dan FluBot siap sebelum kegiatan dimulai.</p>
        </div>
        <span className="admin-readiness-hero-icon" aria-hidden="true"><NavIcon name="configuration" /></span>
      </div>
      <div className="admin-readiness-toolbar">
        {data.reports.length > 1 ? <label className="readiness-select">Pilih kegiatan
          <select value={run?.id ?? ""} onChange={e => onSelect(e.target.value)}>
            {data.reports.map(r => <option key={r.id} value={r.id}>{r.code}</option>)}
          </select>
        </label> : run ? <div className="admin-readiness-current"><span>Kegiatan yang diperiksa</span><strong>{run.code}</strong></div> : null}
        <div className="admin-readiness-refresh"><button className="dash-button" onClick={() => window.location.reload()}>Periksa ulang</button>
          <small>Diperiksa {formatTime(data.checkedAt)} WIB</small></div>
      </div>
    </section>
    {!run ? <section className="dash-panel admin-readiness-empty">
      <NavIcon name="activities" /><h2>Belum ada kegiatan untuk diperiksa</h2>
      <p>Siapkan kegiatan terlebih dahulu. Status soal, materi, dan pembelajaran akan muncul di sini.</p>
      <Link className="dash-button dash-button-primary" href="/peneliti/jadwal">Siapkan kegiatan</Link>
    </section> : <>
      <section className="dash-panel admin-readiness-overview">
        <div className="admin-readiness-heading"><div><p className="admin-readiness-eyebrow">Ringkasan pemeriksaan</p><h2>{!total ? "Status belum tersedia" : pending.length ? "Masih ada persiapan yang perlu dilengkapi" : "Seluruh pemeriksaan terpenuhi"}</h2></div>
          <span className="admin-readiness-score"><strong>{complete}</strong> / {total}<small>pemeriksaan terpenuhi</small></span>
        </div>
        {total > 0 && <progress max={total} value={complete} aria-label={`${complete} dari ${total} pemeriksaan terpenuhi`} />}
        <div className="admin-readiness-capabilities">
          {([
            ["assessment", "assessment", "Tes & jadwal", "Kesiapan konfigurasi tes seluruh kelas."],
            ["learning", "learning", "Kegiatan belajar", "Kesiapan paket dan jadwal pembelajaran."],
            ["dialogue", "sessions", "Dialog FluBot", "Kesiapan naskah dan referensi dialog."],
          ] as const).map(([key, icon, title, description]) => <article key={key}>
            <NavIcon name={icon} /><h3>{title}</h3><p>{description}</p><Status ready={run.capabilities[key]} />
          </article>)}
        </div>
        <p className="admin-readiness-notice"><strong>Mode pengembangan.</strong> Status kesiapan bukan persetujuan penelitian. Akses tes tetap mengikuti jadwal kelas dan prasyarat peserta.</p>
      </section>
      <section className="dash-panel admin-readiness-attention">
        <div className="admin-readiness-heading"><div><h2>Tindak lanjut utama</h2><p>{pending.length ? "Mulai dari persiapan berikut, lalu periksa kembali statusnya." : "Tidak ada tindak lanjut yang tercatat."}</p></div>
          {pending.length > 0 && <span className="admin-readiness-badge is-pending">{pending.length} perlu perhatian</span>}
        </div>
        {pending.length > 0 && <ol className="admin-readiness-actions">
          {pending.slice(0, 3).map((r, i) => {
            const check = checks[r.code];
            return <li key={r.code}><span className="admin-readiness-step" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <div><h3>{check?.label ?? r.code}</h3><p>{check?.action ?? r.action}</p></div>
              {check?.href && <Link href={check.href} aria-label={`Lengkapi ${check.label}`}>Lengkapi <span aria-hidden="true">↗</span></Link>}
            </li>;
          })}
        </ol>}
        <details className="admin-readiness-details" key={run.id}>
          <summary>Lihat semua pemeriksaan ({total}){pending.length > 3 && <span> · {pending.length - 3} tindak lanjut lainnya</span>}</summary>
          <ul className="admin-readiness-checks">{run.requirements.map(r => <li key={r.code}>
            <div className="admin-readiness-heading"><h3>{checks[r.code]?.label ?? r.code}</h3><Status ready={r.ready} /></div>
            <p>{r.reason}</p>{!r.ready && <p><strong>Tindak lanjut:</strong> {r.action}</p>}
          </li>)}</ul>
          {!total && <p>Hasil pemeriksaan belum tersedia. Coba periksa ulang.</p>}
        </details>
      </section>
      <details className="dash-panel admin-readiness-technical" key={`technical-${run.id}`}>
        <summary><span><strong>Rincian konfigurasi &amp; bantuan operator</strong><small>Versi instrumen, paket belajar, serta persiapan berkas teknis.</small></span><span className="admin-readiness-detail-hint">Buka rincian</span></summary>
        <p className="admin-readiness-notice">Konfigurasi yang sudah terikat tidak dapat diganti. Persiapan berkas di sini belum menyimpan perubahan; impor dilakukan oleh operator.</p>
        {children}
      </details>
    </>}
    <nav className="admin-readiness-shortcuts" aria-label="Kelola persiapan">
      <Link href="/peneliti/kelas"><NavIcon name="classes" /><span><strong>Kelas &amp; peserta</strong><small>Kelola guru dan anggota kelas</small></span><span aria-hidden="true">↗</span></Link>
      <Link href="/peneliti/jadwal"><NavIcon name="activities" /><span><strong>Jadwal &amp; akses tes</strong><small>Atur kegiatan dan pembukaan posttest</small></span><span aria-hidden="true">↗</span></Link>
      <Link href="/peneliti/materi"><NavIcon name="learning" /><span><strong>Bahan pembelajaran</strong><small>Lengkapi materi dan sumber belajar</small></span><span aria-hidden="true">↗</span></Link>
    </nav>
  </div>;
}
