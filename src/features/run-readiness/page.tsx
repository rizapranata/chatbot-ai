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
  if (identity.role !== role) redirect(roleHome[identity.role]);
  const env = getEnvironment();
  if (env.APP_MODE !== "DEVELOPMENT")
    return (
      <p>
        Konfigurasi non-fixture ini hanya tersedia di DEVELOPMENT. Aktivasi
        penelitian tidak tersedia.
      </p>
    );
  return (
    <ReadinessPanel
      data={await readRunReadiness(getDatabase(), env, identity)}
    />
  );
}
