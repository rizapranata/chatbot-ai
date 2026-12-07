import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { getEnvironment } from "@/config/env";
import { getAuthEnvironment } from "@/config/auth-env";
import { currentIdentity } from "@/server/auth/current";
import { materialHttp } from "@/server/materials/http";

export async function POST(request: Request) {
  await connection();
  return materialHttp(
    getDatabase(),
    getEnvironment(),
    new URL(getAuthEnvironment().AUTH_BASE_URL).origin,
    currentIdentity,
  )(request);
}
