"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import type { Identity } from "@/server/auth/identity";
import { roleHome } from "@/features/auth/contracts";
import { SessionControls } from "@/features/auth/session-controls";
import { Unavailable } from "./unavailable";

export function DashboardShell({ identity, development, children, classLabel }: {
  identity: Identity; development: boolean; children: React.ReactNode; classLabel?: string;
}) {
  const pathname = usePathname();
  const section = pathname === "/siswa/tes" ? "assessment" : pathname === "/siswa/belajar" ? "learning" : "home";
  const student = identity.role === "STUDENT";
  const roleName = student ? "siswa" : identity.role === "TEACHER" ? "guru" : "peneliti";
  const initials = identity.username.slice(0, 2).toUpperCase();
  return <div className="dashboard">
    <a className="skip-link" href="#dashboard-main">Lewati navigasi ke konten</a>
    <aside className="dash-sidebar">
      <Link href={roleHome[identity.role]} className="dash-logo" aria-label="FluBot — beranda"><span className="brand-drop" aria-hidden="true" /><span>FluBot<small>RUANG BELAJAR FLUIDA</small></span></Link>
      <nav aria-label="Navigasi utama">
        <p className="nav-label">Ruang {roleName}</p>
        <Link className={section === "home" ? "nav-current" : undefined} href={roleHome[identity.role]} aria-current={section === "home" ? "page" : undefined}><span className="nav-icon" aria-hidden="true">▦</span>{student ? "Beranda" : "Ringkasan"}</Link>
        {student ? <>
          <Link href="/siswa/tes" className={section === "assessment" ? "nav-current" : undefined} aria-current={section === "assessment" ? "page" : undefined}><span className="nav-icon" aria-hidden="true">◎</span>Diagnosis & tes</Link>
          <Link href="/siswa/belajar" className={section === "learning" ? "nav-current" : undefined} aria-current={section === "learning" ? "page" : undefined}><span className="nav-icon" aria-hidden="true">◈</span>Ruang belajar</Link>
          <Unavailable variant="nav" icon="▤" label="Posttest" reason="Posttest belum tersedia. Pembukaannya mengikuti jadwal yang ditetapkan server." />
          <Unavailable variant="nav" icon="◷" label="Riwayat belajar" reason="Riwayat kegiatan belum tersedia. Status sesi partisipasi dapat dilihat pada bagian bawah beranda." />
        </> : <>
          <a href="#kelas"><span className="nav-icon" aria-hidden="true">♙</span>Peserta</a>
          <Unavailable variant="nav" icon="▤" label="Tinjauan sesi" reason="Rincian sesi kegiatan belum tersedia." />
          <Unavailable variant="nav" icon="▧" label="Materi & instrumen" reason="Paket tervalidasi belum tersedia. Impor materi dilakukan developer, bukan melalui unggah guru." />
          <a href="#fitur"><span className="nav-icon" aria-hidden="true">◷</span>Pelaksanaan</a>
        </>}
      </nav>
      <div className="dash-sidefoot">
        <p className="dash-tagline">Belajar dari alasan,<br />bukan sekadar jawaban.</p>
        <div className="dash-profile"><span className="dash-avatar" aria-hidden="true">{initials}</span><div><strong>{identity.username}</strong><small>{classLabel || `Akun ${roleName}`}</small></div></div>
        <SessionControls expiresAt={identity.expiresAt} />
        {development && <p className="development-label">DEVELOPMENT · bukan data penelitian</p>}
      </div>
    </aside>
    <div className="dash-workspace">
      <header className="dash-topbar"><span>{student ? "Perjalanan belajar" : "Pemantauan kelas"} / <strong>{section === "assessment" ? "Diagnosis & tes" : section === "learning" ? "Ruang belajar" : student ? "Beranda" : "Ringkasan"}</strong></span><div className="topbar-account"><span className="dash-badge gray">{classLabel || `Ruang ${roleName}`}</span><span className="dash-avatar" aria-hidden="true">{initials}</span></div></header>
      <main id="dashboard-main" tabIndex={-1} className="dash-content">{children}
        {!student && <section id="fitur" className="dash-panel"><p className="eyebrow">Akses kegiatan</p><h2>Perangkat pemantauan</h2><p className="dash-muted">Fitur berikut sedang disiapkan. Pilih tombol untuk melihat statusnya.</p><div className="dash-grid"><Unavailable label="Detail peserta & sesi" reason="Rincian kegiatan dan percakapan belum tersedia. Akses tetap dibatasi sesuai peran dan kelas." /><Unavailable label="Pelaksanaan tes" reason="Pembukaan tes terjadwal belum tersedia." /><Unavailable label="Ekspor data" reason="Ekspor belum diimplementasikan. Belum ada berkas yang dapat diunduh." /></div></section>}
      </main>
    </div>
  </div>;
}
