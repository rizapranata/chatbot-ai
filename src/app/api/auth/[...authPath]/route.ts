import { connection } from "next/server";
import { getEnvironment } from "@/config/env";
import { getAuthEnvironment } from "@/config/auth-env";
import { getDatabase } from "@/server/db";
import { getAuth } from "@/server/auth/runtime";
import { authHttp } from "@/server/auth/http";

async function handle(request: Request) {
  await connection();
  return authHttp(
    getDatabase(),
    getAuth(),
    getEnvironment(),
    getAuthEnvironment(),
  )(request);
}
export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
  handle as OPTIONS,
  handle as HEAD,
};
