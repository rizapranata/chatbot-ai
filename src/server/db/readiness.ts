import type { Environment } from "../../config/env";
import type { Database } from "./connection";

export async function verifyDatabase(
  database: Database,
  env: Environment,
): Promise<void> {
  const result = await database.pool.query<{ mode: string; ready: boolean }>(`
    SELECT mode, (
      to_regclass('public.accounts') IS NOT NULL AND
      to_regclass('public.classes') IS NOT NULL AND
      to_regclass('public.enrollments') IS NOT NULL AND
      to_regclass('public.research_runs') IS NOT NULL AND
      to_regclass('public.participation_sessions') IS NOT NULL AND
      to_regclass('public.auth_user') IS NOT NULL AND
      to_regclass('public.auth_session') IS NOT NULL AND
      to_regclass('public.auth_credential') IS NOT NULL AND
      to_regclass('public.login_throttle') IS NOT NULL
    ) AS ready FROM database_environment WHERE id = 1
  `);
  if (
    result.rows.length !== 1 ||
    result.rows[0].mode !== env.APP_MODE ||
    !result.rows[0].ready
  ) {
    throw new Error("Database is not ready for this environment.");
  }
}
