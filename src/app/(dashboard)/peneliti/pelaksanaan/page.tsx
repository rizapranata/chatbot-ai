import { redirect } from "next/navigation";
// This legacy URL only redirects; it has no instant UI to validate.
export const instant = false;
export default function Page() { redirect("/peneliti/jadwal"); }
