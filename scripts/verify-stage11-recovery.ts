// Only reads synthetic test databases and private test cookies. Never logs cookies.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import {
  parseEnvironment,
  requireDevelopmentDatabase,
} from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";

async function main() {
  const env = parseEnvironment(process.env);
  requireDevelopmentDatabase(env);
  assert.match(
    new URL(env.DATABASE_URL).pathname,
    /^\/flubot_test_10b6_stage_eleven(_load)?(_restore)?$/,
  );
  const dir = process.env.HANDOFF_ARTIFACT_DIR!;
  assert.ok(dir?.startsWith("/tmp/flubot-10b6-"));
  const label = process.argv[2];
  assert.ok(
    ["before", "restored", "restart-http", "restore-http"].includes(label),
  );
  if (label.endsWith("-http")) {
    const saved = JSON.parse(
      await readFile(`${dir}/resume-private.json`, "utf8"),
    );
    assert.equal(saved.length, 35);
    for (const s of saved) {
      const get = async (path: string) => {
        const r = await fetch(process.env.AUTH_BASE_URL + path, {
          headers: { cookie: s.cookie },
          signal: AbortSignal.timeout(30000),
        });
        assert.equal(r.status, 200);
        return (await r.json()).data;
      };
      await get("/api/auth/session");
      const a = await get(`/api/assessments?id=${s.attemptId}`);
      for (const key of ["id", "status", "revision", "responses"])
        assert.deepEqual(a[key], s.attempt[key]);
      const l = await get(`/api/learning?id=${s.learningId}`);
      for (const key of [
        "id",
        "revision",
        "stage",
        "draft",
        "clarifications",
        "hints",
        "history",
      ])
        assert.deepEqual(l[key], s.learning[key]);
      const turns = await get(`/api/dialogue?sessionId=${s.learningId}`);
      assert.ok(turns.length > 0);
    }
    await writeFile(
      `${dir}/${label}.json`,
      JSON.stringify(
        {
          users: saved.length,
          cookiesValid: true,
          resultsAndEvidenceUnchanged: true,
          label,
        },
        null,
        2,
      ),
    );
    console.log(JSON.stringify({ label, passed: saved.length }));
    return;
  }
  const db = createDatabase(env);
  try {
    const tables = await db.pool.query(
      "SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('public','drizzle') ORDER BY schemaname,tablename",
    );
    const result: Record<string, { rows: number; sha256: string }> = {};
    for (const t of tables.rows) {
      const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
      const rows = await db.pool.query(
        `SELECT row_to_json(t)::text AS value FROM ${quote(t.schemaname)}.${quote(t.tablename)} t ORDER BY row_to_json(t)::text`,
      );
      result[t.schemaname + "." + t.tablename] = {
        rows: rows.rowCount!,
        sha256: createHash("sha256")
          .update(rows.rows.map((r) => r.value).join("\n"))
          .digest("hex"),
      };
    }
    await writeFile(
      `${dir}/${label}-hashes.json`,
      JSON.stringify(result, null, 2),
    );
    if (label === "restored")
      assert.deepEqual(
        result,
        JSON.parse(await readFile(`${dir}/before-hashes.json`, "utf8")),
      );
    console.log(
      JSON.stringify({
        label,
        tables: tables.rowCount,
        matched: label === "restored",
      }),
    );
  } finally {
    await db.pool.end();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Recovery assertion failed");
  process.exitCode = 1;
});
