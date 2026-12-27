import { Suspense } from "react";
import { ClassesPage } from "@/features/classes/page";
export default function Page() {
  return (
    <Suspense fallback={<p role="status">Memuat kelas…</p>}>
      <ClassesPage role="RESEARCHER" />
    </Suspense>
  );
}
