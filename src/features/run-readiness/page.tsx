import { canManageResearch } from "@/features/auth/capabilities";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { getDatabase } from "@/server/db";
import { getEnvironment } from "@/config/env";
import { roleHome } from "@/features/auth/contracts";
import { readRunReadiness } from "@/server/run-readiness/service";
import { ReadinessPanel } from "./panel";
export async function ReadinessPage({
  role,
}: {
  role: "TEACHER" | "RESEARCHER";
}) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (role === "RESEARCHER" ? !canManageResearch(identity.role) : identity.role !== role) redirect(roleHome[identity.role]);
  const env = getEnvironment();
  if (env.APP_MODE !== "DEVELOPMENT")
    return (
      <p>
        Konfigurasi non-fixture ini hanya tersedia di DEVELOPMENT. Aktivasi
        penelitian tidak tersedia.
      </p>
    );
  return (
    <>
      {identity.role === "RESEARCHER" && <section className="dash-panel"><h2>Bantuan persiapan teknis</h2><p>Halaman ini digunakan untuk melengkapi bahan pembelajaran. Alur utama penelitian dimulai dari kelas dan peserta.</p><Link className="dash-button" href="/peneliti/kelas">Kembali ke Kelas &amp; peserta</Link>{" "}<Link className="dash-button" href="/peneliti/materi">Kelola bahan pembelajaran</Link></section>}
      <ReadinessPanel data={await readRunReadiness(getDatabase(), env, identity)} />
    </>
  );
}
