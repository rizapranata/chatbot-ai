import { importPosttestContent } from "../src/server/assessment/posttest-content";
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import {
  configureAssessment,
  importInstrument,
} from "../src/server/assessment/admin";
async function main() {
  const action = process.argv[2];
  if (!["import", "configure", "posttest-content"].includes(action) || process.stdin.isTTY)
    throw new Error("Use import/configure with JSON stdin.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 512000) throw new Error("Input too large");
    chunks.push(Buffer.from(chunk));
  }
  const input: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const env = developmentEnvironment();
  const db = createDatabase(env);
  try {
    if (action === "posttest-content") console.log(JSON.stringify(await importPosttestContent(db,env,input)));
    else if (action === "import")
      console.log(
        JSON.stringify({
          instrumentId: await importInstrument(db, env, input),
        }),
      );
    else {
      await configureAssessment(db, env, input);
      console.log("Development assessment configured.");
    }
  } finally {
    await db.pool.end();
  }
}
main().catch(() => {
  console.error(
    "Assessment import/configuration refused. Check schema, immutable version, fixture run and explicit duration/window. No input or keys logged.",
  );
  process.exitCode = 1;
});
