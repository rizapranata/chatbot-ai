import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { getDatabase } from "@/server/db";
import { readLearningHistory } from "@/server/services/learning-history";
import { LearningHistory } from "@/features/learning/history";
import Loading from "../../loading";

async function Content() {
  const actor = await currentIdentity();
  if (!actor) redirect("/login?reason=expired");
  if (actor.role !== "STUDENT") redirect(roleHome[actor.role]);
  const entries = await readLearningHistory(getDatabase(), actor);
  return <LearningHistory entries={entries} />;
}

export default function Page() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
