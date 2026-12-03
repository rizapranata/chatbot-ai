import { connection } from "next/server";
import { currentIdentity } from "@/server/auth/current";
import { getDatabase } from "@/server/db";
import { readDashboard } from "@/server/services/dashboard";
import { route } from "@/server/http/route";
export async function GET(request: Request) {
  await connection();
  return route(async () => readDashboard(getDatabase(), await currentIdentity(request.headers)))(request);
}
