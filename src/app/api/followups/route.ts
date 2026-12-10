import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { getEnvironment } from "@/config/env";
import { getAuthEnvironment } from "@/config/auth-env";
import { currentIdentity } from "@/server/auth/current";
import { posttestHttp } from "@/server/assessment/posttest-http";
async function handle(request: Request) {
  await connection();
  return posttestHttp(
    getDatabase(),
    getEnvironment(),
    new URL(getAuthEnvironment().AUTH_BASE_URL).origin,
    currentIdentity,
    "followup",
  )(request);
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
