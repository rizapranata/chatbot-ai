import { Suspense } from "react";
import { ResearcherWorkspacePage } from "@/features/researcher/workspace-page";

export default function Page() {
  return <Suspense fallback={<p role="status">Memuat halaman…</p>}>
    <ResearcherWorkspacePage view="resources" />
  </Suspense>;
}
