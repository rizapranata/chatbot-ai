import { closeDueFollowups } from "../src/server/assessment/posttest";
import { loadEnvConfig } from "@next/env";
import { getEnvironment } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { closeDueAttempts } from "../src/server/assessment/service";
loadEnvConfig(process.cwd(), true);
const env = getEnvironment();
const db = createDatabase(env);
let stopping = false;
process.on("SIGTERM", () => {
  stopping = true;
});
process.on("SIGINT", () => {
  stopping = true;
});
async function main() {
  try {
    do {
      try {
        const closed = (await closeDueAttempts(db, env)) + (await closeDueFollowups(db, env));
        console.log(
          JSON.stringify({ event: "assessment_deadline_tick", closed }),
        );
      } catch {
        console.error(
          JSON.stringify({ event: "assessment_deadline_tick_failed" }),
        );
        if (process.argv.includes("--once")) process.exitCode = 1;
      }
      if (process.argv.includes("--once")) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } while (!stopping);
  } finally {
    await db.pool.end();
  }
}
void main();
