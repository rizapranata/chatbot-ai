import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { getDatabase } from "@/server/db";
import { readDashboard } from "@/server/services/dashboard";
import { MonitoringPanel } from "@/features/monitoring/panel";

async function Results() {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (identity.role !== "TEACHER") redirect(roleHome[identity.role]);
  const data = await readDashboard(getDatabase(), identity);
  if (data.role !== "TEACHER") return null;
  return <><h1>Hasil &amp; Peserta</h1><MonitoringPanel classrooms={data.classrooms} researcher={false} /></>;
}

export default function Page() {
  return <Suspense fallback={<p role="status">Memuat kelas Anda…</p>}><Results /></Suspense>;
}
