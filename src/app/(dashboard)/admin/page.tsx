import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { canAdministerAccounts } from "@/features/auth/capabilities";
import { roleHome } from "@/features/auth/contracts";
import { NavIcon } from "@/features/dashboard/nav-icon";
import { StatusPanel } from "@/components/status-panel";

async function AdminHome() {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (!canAdministerAccounts(identity.role)) redirect(roleHome[identity.role]);
  return (
    <>
      <header className="class-page-header">
        <p className="eyebrow">Ruang Admin</p>
        <h1>Administrasi dan penelitian</h1>
        <p className="dash-intro">
          Daftar guru → buat kelas dan pilih guru → daftar siswa dan pilih kelas → atur jadwal.
        </p>
      </header>
      {([
        { title: "Pengelolaan akun", links: [
          { href: "/admin/akun-guru", title: "Akun guru", description: "Daftarkan guru dan kelola akses mengajar.", icon: "participants" },
          { href: "/admin/akun-siswa", title: "Akun siswa", description: "Daftarkan siswa dan tempatkan dalam kelas.", icon: "classes" },
        ] },
        { title: "Ruang kerja penelitian", links: [
          { href: "/peneliti/kelas", title: "Kelas & peserta", description: "Atur guru penanggung jawab dan anggota kelas.", icon: "classes" },
          { href: "/peneliti/jadwal", title: "Jadwal", description: "Siapkan waktu pelaksanaan kegiatan dan tes.", icon: "activities" },
          { href: "/peneliti/hasil", title: "Hasil & ekspor", description: "Tinjau hasil peserta dan unduh data penelitian.", icon: "results" },
          { href: "/peneliti/materi", title: "Bahan pembelajaran", description: "Kelola materi yang digunakan dalam pembelajaran.", icon: "learning" },
          { href: "/peneliti/konfigurasi", title: "Konfigurasi & kesiapan", description: "Periksa pengaturan dan kesiapan penelitian.", icon: "configuration" },
          { href: "/peneliti/status-bahan", title: "Status bahan", description: "Pantau ketersediaan bahan penelitian.", icon: "overview" },
        ] },
      ] as const).map(section => (
        <StatusPanel key={section.title} title={section.title}>
          <nav className="admin-shortcut-grid" aria-label={section.title}>
            {section.links.map(link => (
              <Link key={link.href} href={link.href} className="admin-shortcut">
                <span className="admin-shortcut-icon" aria-hidden="true"><NavIcon name={link.icon} /></span>
                <span className="admin-shortcut-text"><strong>{link.title}</strong><small>{link.description}</small></span>
                <span className="admin-shortcut-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </nav>
        </StatusPanel>
      ))}
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Memuat ruang Admin…</p>}>
      <AdminHome />
    </Suspense>
  );
}
