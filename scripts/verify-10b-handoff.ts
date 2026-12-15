// Synthetic handoff preparation only. Never run against application/research data.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  parseEnvironment,
  requireDevelopmentDatabase,
} from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { provisionAccount } from "../src/server/auth/provision";
import { provisionDevelopmentClass } from "../src/server/learning/development";
import {
  importInstrument,
  configureAssessment,
} from "../src/server/assessment/admin";
import { startAttempt, accessAttempt } from "../src/server/assessment/service";
import { configureLearning } from "../src/server/learning/admin";
import {
  importMaterial,
  publishMaterial,
  buildIndex,
  bindIndex,
} from "../src/server/materials/admin";
import { OllamaEmbedder } from "../src/server/materials/ollama";
import { configureDialogue } from "../src/server/dialogue/admin";
import { assessmentFixture } from "../fixtures/development/assessment";
import { learningFixture } from "../fixtures/development/learning";
import { syntheticPdf } from "../fixtures/development/pdf";
import { concepts } from "../src/features/assessment/contracts";
import type { Identity } from "../src/server/auth/identity";

type Pending = {
  database: string;
  runId: string;
  documentId: string;
  rubricVersion: string;
  runs: unknown[];
  createdAt: string;
};
async function finishModel(
  db: ReturnType<typeof createDatabase>,
  env: ReturnType<typeof parseEnvironment>,
  dir: string,
  state: Pending,
  embeddingModel: string,
  dialogueModel: string,
) {
  assert.equal(state.database, new URL(env.DATABASE_URL).pathname);
  assert.equal(
    (
      await db.pool.query(
        "SELECT 1 FROM research_runs WHERE id=$1 AND code='handoff-learning-synthetic' AND status='DRAFT' AND NOT is_fixture",
        [state.runId],
      )
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await db.pool.query(
        "SELECT 1 FROM material_documents WHERE id=$1 AND code='handoff-synthetic' AND NOT fixture AND status='PUBLISHED'",
        [state.documentId],
      )
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await db.pool.query(
        "SELECT 1 FROM run_material_indexes WHERE run_id=$1",
        [state.runId],
      )
    ).rowCount,
    0,
    "Already bound; do not repeat model setup",
  );
  const provider = new OllamaEmbedder(),
    models = await provider.models();
  const model = models.find((m) => m.model === dialogueModel);
  assert.ok(model, "Local dialogue model absent");
  const start = Date.now(),
    spec = await provider.describe(embeddingModel);
  const index = await buildIndex(
    db,
    env,
    {
      code: "handoff-synthetic",
      version: 1,
      documentIds: [state.documentId],
      fixture: false,
      ...spec,
    },
    provider,
  );
  await bindIndex(db, env, state.runId, index.indexId);
  const chunk = (
    await db.pool.query(
      "SELECT id,content FROM material_chunks WHERE index_id=$1 LIMIT 1",
      [index.indexId],
    )
  ).rows[0];
  const config = {
    runId: state.runId,
    indexId: index.indexId,
    version: "SYNTHETIC-ID-v1",
    fixture: false,
    ...model,
    rubricVersion: state.rubricVersion,
    reviewedBy: "SYNTHETIC HARNESS",
    expertEvidence: ["SYNTHETIC ASSERTION, NOT EXPERT APPROVAL"],
    claimsAndQuestionsApproved: true,
    responseLanguage: "id",
    sourceAlignmentReviewed: true,
    units: [
      {
        id: "synthetic-reflection",
        questionId: "HYDROSTATIC:shared:REFLECTION:0",
        stage: "REFLECTION",
        text: "NASKAH SINTETIS: bukti mana yang mendukung refleksimu?",
        support: [{ sourceId: chunk.id, quote: chunk.content }],
        fallback: true,
      },
    ],
  };
  await configureDialogue(db, env, config);
  await writeFile(join(dir, "dialogue.json"), JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
  await writeFile(
    join(dir, "setup.json"),
    JSON.stringify(
      {
        synthetic: true,
        actualOllama: process.env.HANDOFF_PROVIDER !== "stub",
        embedding: spec,
        dialogue: model,
        indexMs: Date.now() - start,
        runs: state.runs,
        createdAt: state.createdAt,
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
}

async function main() {
  const env = parseEnvironment(process.env);
  requireDevelopmentDatabase(env);
  assert.match(
    new URL(env.DATABASE_URL).pathname,
    /^\/flubot_test_10b6_[a-z_]+$/,
  );
  const dir = process.env.HANDOFF_ARTIFACT_DIR;
  assert.ok(
    dir && dir.startsWith("/tmp/flubot-10b6-"),
    "Explicit temporary artifact directory required",
  );
  const auth = {
    AUTH_BASE_URL: process.env.AUTH_BASE_URL!,
    AUTH_SECRET: process.env.AUTH_SECRET!,
  };
  assert.ok(auth.AUTH_BASE_URL && auth.AUTH_SECRET);
  const password = process.env.HANDOFF_TEST_PASSWORD;
  assert.ok(password && password.length >= 12);
  const embeddingModel = process.env.HANDOFF_EMBEDDING_MODEL,
    dialogueModel = process.env.HANDOFF_DIALOGUE_MODEL;
  assert.ok(
    embeddingModel && dialogueModel,
    "Explicit local test models required; no automatic fallback",
  );
  assert.ok(
    ["actual", "stub"].includes(process.env.HANDOFF_PROVIDER ?? ""),
    "Declare HANDOFF_PROVIDER=actual or stub explicitly",
  );
  const db = createDatabase(env);
  try {
    if (process.argv.includes("--resume-model")) {
      const state = JSON.parse(
        await readFile(join(dir, "pending-model.json"), "utf8"),
      ) as Pending;
      await finishModel(db, env, dir, state, embeddingModel, dialogueModel);
      console.log(
        JSON.stringify({
          prepared: true,
          synthetic: true,
          actualOllama: process.env.HANDOFF_PROVIDER !== "stub",
          resumedModel: true,
        }),
      );
      return;
    }
    assert.equal(
      (
        await db.pool.query(
          "SELECT tablename FROM pg_tables WHERE schemaname='public'",
        )
      ).rowCount,
      0,
      "Fresh empty database required",
    );
    await mkdir(dir, { recursive: true });
    execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
      env: process.env,
      stdio: "pipe",
    });
    const teacher = await provisionAccount(db, env, auth, {
      username: "handoff-teacher",
      password,
      role: "TEACHER",
      fixture: false,
    });
    await provisionAccount(db, env, auth, {
      username: "handoff-researcher",
      password,
      role: "RESEARCHER",
      fixture: false,
    });
    const pack = {
      ...learningFixture(),
      fixture: false,
      version: "SYNTHETIC-HANDOFF-ONLY-v1",
      evaluator: "UNAVAILABLE",
      reviewReference: "SYNTHETIC HARNESS, NOT EXPERT APPROVAL",
      prompts: Object.fromEntries(
        concepts.flatMap((c) =>
          ["ORIENTATION", "REFLECTION"].map((s) => [
            `${c}:shared:${s}:0`,
            "NASKAH SINTETIS UNTUK UJI: catat bukti dan alasanmu.",
          ]),
        ),
      ),
    };
    const now = new Date(),
      day = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
    const dayStart = new Date(`${day}T00:00:00+07:00`),
      dayEnd = `${day}T23:59:59+07:00`;
    assert.ok(
      now.getTime() - dayStart.getTime() > 3600000 &&
        Date.parse(dayEnd) - now.getTime() > 3600000,
      "Run outside Jakarta midnight boundary",
    );
    const learningOpen = new Date(dayStart.getTime() + 1000).toISOString();
    function instrument(phase: "PRE" | "POST") {
      const p = assessmentFixture();
      return {
        ...p,
        code: `handoff_${phase.toLowerCase()}`,
        fixture: false,
        title: `SYNTHETIC ${phase} — NOT RESEARCH`,
        form: {
          pairId: "handoff_synthetic",
          phase,
          sourceDocument: "SYNTHETIC TEST ONLY",
          sourceChecksum: "a".repeat(64),
          sourcePages: [1],
          consecutiveGroups: [[p.items[7].id, p.items[8].id]],
        },
        items: p.items.map((i, n) => ({
          ...i,
          sourceNumber: n + 1,
          prompt: `SYNTHETIC ${phase} ${n + 1}: ${i.prompt}`,
        })),
      };
    }
    const preId = await importInstrument(db, env, instrument("PRE")),
      postId = await importInstrument(db, env, instrument("POST"));
    const runs = [];
    for (const kind of ["learning", "post"] as const) {
      const run = await provisionDevelopmentClass(db, env, {
        runCode: `handoff-${kind}-synthetic`,
        classCode: `handoff-${kind}-class`,
        teacherAccountId: teacher.id,
        fixture: false,
      });
      const postOpensAt = new Date(
        kind === "learning"
          ? now.getTime() + 30 * 60000
          : now.getTime() - 60000,
      ).toISOString();
      await configureAssessment(db, env, {
        runId: run.runId,
        phase: "PRE",
        instrumentId: preId,
        allowOwnerDraft: true,
        durationSeconds: 1800,
        opensAt: dayStart.toISOString(),
        closesAt: dayEnd,
      });
      await configureAssessment(db, env, {
        runId: run.runId,
        phase: "POST",
        instrumentId: postId,
        allowOwnerDraft: true,
        durationSeconds: 1800,
        opensAt: postOpensAt,
        closesAt: dayEnd,
      });
      await configureLearning(db, env, {
        runId: run.runId,
        opensAt: learningOpen,
        closesAt: dayEnd,
        package: pack,
      });
      for (const name of kind === "learning"
        ? ["student", "control", "pre"]
        : ["post"]) {
        const account = await provisionAccount(db, env, auth, {
          username: `handoff-${name}`,
          password,
          role: "STUDENT",
          fixture: false,
          classId: run.classId,
          group: name === "control" ? "CONTROL" : "EXPERIMENTAL",
        });
        const identity: Identity = {
          id: account.id,
          role: "STUDENT",
          username: `handoff-${name}`,
          expiresAt: new Date(now.getTime() + 7200000).toISOString(),
        };
        if (name === "student" || name === "post") {
          const enrollment = (
            await db.pool.query(
              "SELECT id FROM enrollments WHERE account_id=$1",
              [account.id],
            )
          ).rows[0].id;
          let a = await startAttempt(db, env, identity, enrollment, "PRE");
          for (let n = 0; n < a.items.length; n++) {
            a = await accessAttempt(db, env, identity, a.id, {
              action: "save",
              revision: a.revision,
              itemId: a.items[n].id,
              response: { answer: "a", reason: "r", confident: true },
            });
            if (n < a.items.length - 1)
              a = await accessAttempt(db, env, identity, a.id, {
                action: "navigate",
                revision: a.revision,
                index: n + 1,
              });
          }
          await accessAttempt(db, env, identity, a.id, {
            action: "submit",
            revision: a.revision,
          });
        }
      }
      runs.push({ ...run, kind, postOpensAt, postClosesAt: dayEnd });
    }
    await provisionDevelopmentClass(db, env, {
      runCode: "handoff-incomplete-synthetic",
      classCode: "handoff-incomplete-class",
      teacherAccountId: teacher.id,
      fixture: false,
    });
    const quote =
      "SYNTHETIC SOFTWARE TEST ONLY. This material contains no scientific claims or assessment keys. Record the available evidence and explain which observation supports your reflection.";
    const path = join(dir, "synthetic.pdf");
    await writeFile(path, syntheticPdf([quote]), { mode: 0o600 });
    const doc = await importMaterial(db, env, {
      path,
      code: "handoff-synthetic",
      version: 1,
      title: "SYNTHETIC SOFTWARE TEST, NOT RESEARCH",
      fixture: false,
      purpose: "MATERIAL",
      importedBy: "SYNTHETIC HARNESS",
      pageMap: [{ page: 1, concept: "HYDROSTATIC", stages: ["REFLECTION"] }],
    });
    await publishMaterial(db, env, {
      documentId: doc.id,
      reviewedBy: "SYNTHETIC HARNESS",
      expertEvidence: ["SYNTHETIC ASSERTION, NOT EXPERT APPROVAL"],
      reviewedPages: [1],
      formulasChecked: true,
      extractionMatchesSource: true,
      noAssessmentKeys: true,
      approvedForStudentMaterial: true,
    });
    const state = {
      database: new URL(env.DATABASE_URL).pathname,
      runId: runs[0].runId,
      documentId: doc.id,
      rubricVersion: pack.version,
      runs,
      createdAt: now.toISOString(),
    };
    await writeFile(join(dir, "pending-model.json"), JSON.stringify(state), {
      mode: 0o600,
    });
    await finishModel(db, env, dir, state, embeddingModel, dialogueModel);

    console.log(
      JSON.stringify({
        prepared: true,
        synthetic: true,
        actualOllama: process.env.HANDOFF_PROVIDER !== "stub",
        artifacts: dir,
      }),
    );
  } finally {
    await db.pool.end();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Preparation failed");
  process.exitCode = 1;
});
