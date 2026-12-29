import { canManageResearch } from "@/features/auth/capabilities";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { ClassManager } from "./manager";
export async function ClassesPage({
  role,
  params,
}: {
  role: "RESEARCHER" | "TEACHER";
  params?: Promise<{ id: string }>;
}) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (role === "RESEARCHER" ? !canManageResearch(identity.role) : identity.role !== role) redirect(roleHome[identity.role]);
  return (
    <ClassManager
      key={params ? (await params).id : "list"}
      researcher={canManageResearch(identity.role)}
      admin={identity.role === "ADMIN"}
      id={params ? (await params).id : undefined}
    />
  );
}
