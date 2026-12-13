import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { provisionDevelopmentClass } from "../src/server/learning/development";
import { configureLearning } from "../src/server/learning/admin";
async function main() {
  const action = process.argv[2];
  if (process.stdin.isTTY || process.argv.length !== 3 || !["class", "learning"].includes(action)) throw new Error("Usage");
  const parts: Buffer[] = []; let size = 0;
  for await (const chunk of process.stdin) { size += chunk.length; if (size > 262144) throw new Error("Size"); parts.push(Buffer.from(chunk)); }
  const input: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
  const env = developmentEnvironment(), db = createDatabase(env);
  try {
    const result = action === "class" ? await provisionDevelopmentClass(db,env,input) : await configureLearning(db,env,input);
    console.log(JSON.stringify({ event: "development_configured", ...result }));
  } finally { await db.pool.end(); }
}
main().catch(() => { console.error("Konfigurasi ditolak. Gunakan development:configure class|learning < input.json; periksa DEVELOPMENT lokal, kecocokan data non-fixture, prasyarat, jadwal eksplisit dan versi immutable. Input tidak dicetak."); process.exitCode = 1; });
