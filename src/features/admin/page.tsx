import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { AccountManager } from "./accounts";
export async function AccountsPage({ role }: { role: "TEACHER" | "STUDENT" }) {
  const identity = await currentIdentity();
  if (!identity) redirect("/login?reason=expired");
  if (identity.role !== "ADMIN") redirect(roleHome[identity.role]);
  return <AccountManager role={role} />;
}
