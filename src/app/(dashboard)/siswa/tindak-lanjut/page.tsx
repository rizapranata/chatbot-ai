import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { AssessmentWorkspace } from "@/features/assessment/components/workspace";
import Loading from "../../loading";

async function Content() {
  const actor = await currentIdentity();
  if (!actor) redirect("/login?reason=expired");
  if (actor.role !== "STUDENT") redirect(roleHome[actor.role]);
  return <AssessmentWorkspace followup />;
}
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
