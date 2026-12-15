import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { configureDialogue, inspectDialogueSources } from "../src/server/dialogue/admin";
import { DialogueConfigurationError } from "../src/server/dialogue/configuration";
async function main() {
  const mode = process.argv[2] ?? "import";
  if (!["import", "validate", "sources"].includes(mode) || process.stdin.isTTY)
    throw new DialogueConfigurationError("Gunakan import/validate/sources dengan JSON stdin privat.");
  let body = "";
  for await (const chunk of process.stdin) {
    body += chunk;
    if (body.length > 500000) throw new DialogueConfigurationError("Input maksimum 500 KB.");
  }
  const env = developmentEnvironment(), db = createDatabase(env);
  try {
    const input = JSON.parse(body);
    console.log(JSON.stringify(mode === "sources" ? await inspectDialogueSources(db,env,input) :
      await configureDialogue(db,env,input,mode === "validate")));
  } finally { await db.pool.end(); }
}
main().catch(e => {
  console.error(e instanceof DialogueConfigurationError ? e.message :
    "Konfigurasi ditolak. Periksa JSON, DEVELOPMENT dan koneksi database. Input tidak dicatat.");
  process.exitCode = 1;
});
