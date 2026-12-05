import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { LearningWorkspace } from "@/features/learning/components/workspace";
import { getEnvironment } from "@/config/env";
import Loading from "../../loading";

async function Content() {
  const actor = await currentIdentity();
  if (!actor) redirect("/login?reason=expired");
  if (actor.role !== "STUDENT") redirect(roleHome[actor.role]);
  if (getEnvironment().APP_MODE !== "DEVELOPMENT")
    return (
      <section className="dash-panel">
        <h1>Kegiatan belum tersedia</h1>
        <p>
          Paket pembelajaran dan evaluator tervalidasi belum tersedia. Aktivasi
          penelitian tetap diblokir.
        </p>
      </section>
    );
  return <LearningWorkspace />;
}
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
