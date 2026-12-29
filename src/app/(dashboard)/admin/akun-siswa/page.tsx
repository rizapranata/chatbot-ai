import { Suspense } from "react";
import { AccountsPage } from "@/features/admin/page";
export default function Page() {
  return (
    <Suspense fallback={<p role="status">Memuat akun…</p>}>
      <AccountsPage role="STUDENT" />
    </Suspense>
  );
}
