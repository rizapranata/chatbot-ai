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
  const section = pathname === "/guru/hasil" ? "results" : pathname?.endsWith("/konfigurasi") ? "configuration" : pathname === "/peneliti/materi" ? "materials" : pathname === "/siswa/tes" ? "assessment" : pathname === "/siswa/belajar" ? "learning" : "home";
  const student = identity.role === "STUDENT";
  const roleName = student ? "siswa" : identity.role === "TEACHER" ? "guru" : "peneliti";
  const configurationLabel = identity.role === "TEACHER" ? "Kegiatan & Kesiapan" : "Konfigurasi & kesiapan";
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
          <Link href="/siswa/tes"><span className="nav-icon" aria-hidden="true">▤</span>Posttest</Link>
          <Unavailable variant="nav" icon="◷" label="Riwayat belajar" reason="Riwayat kegiatan belum tersedia. Status sesi partisipasi dapat dilihat pada bagian bawah beranda." />
        </> : identity.role === "TEACHER" ? <>
          <Link href="/guru/konfigurasi" className={section === "configuration" ? "nav-current" : undefined} aria-current={section === "configuration" ? "page" : undefined}>{configurationLabel}</Link>
          <Link href="/guru/hasil" className={section === "results" ? "nav-current" : undefined} aria-current={section === "results" ? "page" : undefined}>Hasil &amp; Peserta</Link>
        </> : <>
          <Link href={`${roleHome[identity.role]}/konfigurasi`} className={section === "configuration" ? "nav-current" : undefined} aria-current={section === "configuration" ? "page" : undefined}>Konfigurasi & kesiapan</Link>
          <a href={`${roleHome[identity.role]}#monitoring`}><span className="nav-icon" aria-hidden="true">♙</span>Peserta & ekspor</a>
          <a href={`${roleHome[identity.role]}#monitoring`}><span className="nav-icon" aria-hidden="true">▤</span>Tinjauan sesi</a>
          <a href={`${roleHome[identity.role]}#monitoring`}><span className="nav-icon" aria-hidden="true">▧</span>Status bahan</a>
          {identity.role === "RESEARCHER" && <Link href="/peneliti/materi" className={section === "materials" ? "nav-current" : undefined} aria-current={section === "materials" ? "page" : undefined}><span className="nav-icon" aria-hidden="true">▧</span>Kelola Materi</Link>}
          <a href={`${roleHome[identity.role]}#fitur`}><span className="nav-icon" aria-hidden="true">◷</span>Pelaksanaan</a>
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
      <header className="dash-topbar"><span>{student ? "Perjalanan belajar" : "Pemantauan kelas"} / <strong>{section === "results" ? "Hasil & Peserta" : section === "configuration" ? configurationLabel : section === "materials" ? "Kelola Materi" : section === "assessment" ? "Diagnosis & tes" : section === "learning" ? "Ruang belajar" : student ? "Beranda" : "Ringkasan"}</strong></span><div className="topbar-account"><span className="dash-badge gray">{classLabel || `Ruang ${roleName}`}</span><span className="dash-avatar" aria-hidden="true">{initials}</span></div></header>
      <main id="dashboard-main" tabIndex={-1} className="dash-content">{children}
        {identity.role === "RESEARCHER" && section !== "materials" && section !== "configuration" && <section id="fitur" className="dash-panel"><h2>Perangkat pemantauan</h2><p>Kelola jadwal posttest melalui panel jadwal. Pilih kelas di monitoring untuk meninjau peserta, mencatat insiden, dan mengunduh ekspor pseudonim.</p><a className="dash-button" href="#monitoring">Buka monitoring</a></section>}
      </main>
    </div>
  </div>;
}
