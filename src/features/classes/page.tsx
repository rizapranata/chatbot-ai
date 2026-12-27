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
  if (identity.role !== role) redirect(roleHome[identity.role]);
  return (
    <ClassManager
      key={params ? (await params).id : "list"}
      researcher={role === "RESEARCHER"}
      id={params ? (await params).id : undefined}
    />
  );
}
