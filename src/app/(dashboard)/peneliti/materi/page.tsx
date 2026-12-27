import { canManageResearch } from "@/features/auth/capabilities";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { MaterialManager } from "@/features/materials/manager";

async function ResearcherMaterials() {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (!canManageResearch(identity.role)) redirect(roleHome[identity.role]);
  return <MaterialManager />;
}

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Memuat Kelola Materi…</p>}>
      <ResearcherMaterials />
    </Suspense>
  );
}
