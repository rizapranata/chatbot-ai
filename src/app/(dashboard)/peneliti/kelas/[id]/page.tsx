import { Suspense } from "react";
import { ClassesPage } from "@/features/classes/page";
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p role="status">Memuat kelas…</p>}>
      <ClassesPage role="RESEARCHER" params={params} />
    </Suspense>
  );
}
