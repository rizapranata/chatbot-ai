import { createHash } from "node:crypto";
import type { Database } from "../db/connection";
import { AppError } from "../http/errors";

export async function consumeLoginAttempt(
  database: Database,
  username?: string,
) {
  // Global budget also bounds arbitrary usernames/malformed requests without trusting forwarding headers.
  const key =
    username === undefined
      ? "login-global"
      : `login-user:${createHash("sha256").update(username).digest("hex")}`;
  const limit = username === undefined ? 200 : 5;
  const result = await database.pool.query<{ attempts: number }>(
    `
    INSERT INTO login_throttle (key, attempts, reset_at) VALUES ($1, 1, clock_timestamp() + interval '60 seconds')
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN login_throttle.reset_at <= clock_timestamp() THEN 1 ELSE login_throttle.attempts + 1 END,
      reset_at = CASE WHEN login_throttle.reset_at <= clock_timestamp() THEN clock_timestamp() + interval '60 seconds' ELSE login_throttle.reset_at END
    RETURNING attempts
  `,
    [key],
  );
  if (result.rows[0].attempts > limit) throw new AppError("RATE_LIMITED", 429);
  // Bound retention of technical attempt keys; no password, raw username or IP is stored.
  await database.pool.query(
    "DELETE FROM login_throttle WHERE reset_at < clock_timestamp() - interval '1 day'",
  );
}
