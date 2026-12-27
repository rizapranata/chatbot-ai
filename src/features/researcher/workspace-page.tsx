import { canManageResearch } from "@/features/auth/capabilities";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { getDatabase } from "@/server/db";
import { readDashboard } from "@/server/services/dashboard";
import { MonitoringPanel } from "@/features/monitoring/panel";
import { ResearchSchedulePage } from "./schedule";

const pages = {
  participants: [
    "Hasil & ekspor",
    "Lihat hasil peserta dan unduh data penelitian per kelas.",
  ],
  resources: [
    "Status bahan",
    "Periksa bahan yang digunakan setiap kegiatan kelas.",
  ],
  execution: [
    "Jadwal",
    "Atur waktu akses posttest untuk setiap kelas dalam jadwal kegiatan.",
  ],
} as const;

export async function ResearcherWorkspacePage({
  view,
}: {
  view: keyof typeof pages;
}) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (!canManageResearch(identity.role)) redirect(roleHome[identity.role]);
  const [title, description] = pages[view];
  const header = (
    <header className="class-page-header">
      <p className="eyebrow">
        {view === "participants"
            ? "Langkah 3 dari 3"
            : "Bantuan teknis"}
      </p>
      <h1>{title}</h1>
      <p className="dash-intro">{description}</p>
    </header>
  );
  if (view === "execution") return <ResearchSchedulePage />;
  const data = await readDashboard(getDatabase(), identity);
  if (data.role === "STUDENT" || !canManageResearch(data.role)) return null;
  return (
    <>
      {header}
      <MonitoringPanel classrooms={data.classrooms} researcher view={view} />
    </>
  );
}
