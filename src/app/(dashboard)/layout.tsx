import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { getDatabase } from "@/server/db";
import { getEnvironment } from "@/config/env";
import { DashboardShell } from "@/features/dashboard/shell";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  // Shell metadata only; page data and authorization remain checked on every page/API.
  const memberships =
    identity.role === "STUDENT"
      ? await getDatabase().pool.query<{ code: string }>(
          "SELECT DISTINCT COALESCE(c.name,c.code) AS code FROM classes c JOIN enrollments e ON e.class_id=c.id WHERE e.account_id=$1 ORDER BY code",
          [identity.id],
        )
      : null;
  return (
    <DashboardShell
      identity={identity}
      classLabel={memberships?.rows.map((row) => row.code).join(" · ")}
      development={getEnvironment().APP_MODE === "DEVELOPMENT"}
    >
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="dashboard-loading" role="status">
          Mempersiapkan ruang Anda…
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
