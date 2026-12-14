import { Suspense } from "react";
import { ReadinessPage } from "@/features/run-readiness/page";
export default function Page() { return <Suspense fallback={<p role="status">Memeriksa kesiapan…</p>}><ReadinessPage role="RESEARCHER" /></Suspense>; }
