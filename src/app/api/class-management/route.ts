import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { getAuthEnvironment } from "@/config/auth-env";
import { currentIdentity } from "@/server/auth/current";
import { classesHttp } from "@/server/classes/http";
async function handle(request: Request) {
  await connection();
  return classesHttp(
    getDatabase(),
    new URL(getAuthEnvironment().AUTH_BASE_URL).origin,
    currentIdentity,
  )(request);
}
export const GET = handle;
export const POST = handle;
