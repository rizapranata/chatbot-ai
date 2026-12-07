import { z } from "zod";
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import {
  importMaterial,
  previewMaterial,
  publishMaterial,
  buildIndex,
  bindIndex,
} from "../src/server/materials/admin";
import { searchMaterials } from "../src/server/materials/retrieval";

async function main() {
  const action = process.argv[2];
  if (
    !["import", "preview", "publish", "index", "bind", "search"].includes(
      action,
    ) ||
    process.argv.length !== 3 ||
    process.stdin.isTTY
  )
    throw new Error("JSON stdin required");
  let body = "";
  for await (const chunk of process.stdin) {
    body += chunk;
    if (body.length > 100000) throw new Error("Input too large");
  }
  const input = JSON.parse(body),
    env = developmentEnvironment(),
    db = createDatabase(env);
  try {
    let output: unknown;
    if (action === "import") output = await importMaterial(db, env, input);
    else if (action === "preview")
      output = await previewMaterial(
        db,
        env,
        z.object({ documentId: z.uuid() }).strict().parse(input).documentId,
      );
    else if (action === "publish")
      output = await publishMaterial(db, env, input);
    else if (action === "index") output = await buildIndex(db, env, input);
    else if (action === "bind") {
      const v = z
        .object({ runId: z.uuid(), indexId: z.uuid() })
        .strict()
        .parse(input);
      output = await bindIndex(db, env, v.runId, v.indexId);
    } else {
      const { actorId, ...query } = input;
      z.uuid().parse(actorId);
      const a = (
        await db.pool.query(
          "SELECT id,username,role FROM accounts WHERE id=$1 AND enabled",
          [actorId],
        )
      ).rows[0];
      if (!a) throw new Error("Actor missing");
      output = await searchMaterials(
        db,
        env,
        { ...a, expiresAt: new Date(Date.now() + 60000).toISOString() },
        query,
      );
    }
    console.log(JSON.stringify(output));
  } finally {
    await db.pool.end();
  }
}

main().catch(() => {
  console.error(
    "Material command refused/failed. Check local DEVELOPMENT, input schema, private PDF, review, pgvector and Ollama model/digest/dimension. No credentials or document text logged.",
  );
  process.exitCode = 1;
});
