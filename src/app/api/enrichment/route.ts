import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { getEnvironment } from "@/config/env";
import { currentIdentity } from "@/server/auth/current";
import { enrichmentHttp } from "@/server/research/video";
async function handle(request: Request) {
  await connection();
  return enrichmentHttp(getDatabase(), getEnvironment(), currentIdentity)(request);
}
export const GET = handle;
export const HEAD = handle;
