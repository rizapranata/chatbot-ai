import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { route } from "@/server/http/route";
import { healthService } from "@/server/services/health";

const health = route(async () => healthService(getDatabase));
// Node.js is the default. cacheComponents disallows explicit segment runtime config.
export async function GET(request: Request) {
  // Outside the error wrapper: Next's dynamic-render signal must not be swallowed.
  await connection();
  return health(request);
}
