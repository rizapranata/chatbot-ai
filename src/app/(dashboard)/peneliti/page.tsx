import Loading from "../loading";
import { Suspense } from "react";
import { RolePage } from "@/features/auth/role-page";
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <RolePage role="RESEARCHER" />
    </Suspense>
  );
}
