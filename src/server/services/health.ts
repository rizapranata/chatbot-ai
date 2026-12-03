import { getEnvironment } from "../../config/env";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { AppError } from "../http/errors";

export async function healthService(getDatabase: () => Database) {
  try {
    await verifyDatabase(getDatabase(), getEnvironment());
    return { status: "ok" as const };
  } catch { throw new AppError("SERVICE_UNAVAILABLE", 503); }
}
