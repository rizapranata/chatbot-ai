import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { canAdministerAccounts } from "@/features/auth/capabilities";
import { roleHome } from "@/features/auth/contracts";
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
          Akses seluruh fitur penelitian dari ruang kerja bersama.
        </p>
      </header>
      <StatusPanel title="Ruang kerja penelitian">
        <ul>
          <li>
            <Link href="/peneliti/kelas">Kelas &amp; peserta</Link>
          </li>
          <li>
            <Link href="/peneliti/jadwal">Jadwal</Link>
          </li>
          <li>
            <Link href="/peneliti/hasil">Hasil &amp; ekspor</Link>
          </li>
          <li>
            <Link href="/peneliti/materi">Bahan pembelajaran</Link>
          </li>
          <li>
            <Link href="/peneliti/konfigurasi">Konfigurasi &amp; kesiapan</Link>
          </li>
          <li>
            <Link href="/peneliti/status-bahan">Status bahan</Link>
          </li>
        </ul>
      </StatusPanel>
      <StatusPanel title="Pengelolaan akun">
        <p>
          Pendaftaran guru/siswa, reset password, dan penonaktifan akun belum
          tersedia.
        </p>
      </StatusPanel>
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
