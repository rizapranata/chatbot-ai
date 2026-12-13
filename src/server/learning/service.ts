import { configSchema as dialogueConfigSchema } from "../dialogue/policy";
import {
  applyMedia,
  investigationView,
  investigationComplete,
} from "../investigation/machine";
import { createHash } from "node:crypto";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { transaction } from "../assessment/service";
import { conceptNames } from "../../features/assessment/contracts";
import type { Results } from "../assessment/scoring";
import {
  buildPlan,
  packageSchema,
  type ConceptPlan,
  type LearningPackage,
} from "./plan";
import {
  initialState,
  questionId,
  scopeKey,
  budgetFor,
  transition,
  type LearningState,
} from "./machine";
import { evaluateFixture, fields } from "./evaluator";
import {
  commandSchema,
  type LearningCommand,
  type LearningView,
} from "../../features/learning/contracts";
import type { PoolClient } from "pg";

type Row = {
  id: string;
  enrollment_id: string;
  revision: number;
  state: LearningState;
  plan: ConceptPlan[];
};

function actor(identity: Identity | null, env: Environment) {
  const a = requireIdentity(identity);
  if (a.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  if (env.APP_MODE !== "DEVELOPMENT")
    throw new AppError("LEARNING_BLOCKED", 409);
  return a;
}

async function context(
  c: PoolClient,
  enrollmentId: string,
  identity: Identity,
  env: Environment,
) {
  const q = await c.query(
    `SELECT e.*,r.is_fixture AS run_fixture,a.is_fixture AS account_fixture, cl.is_fixture AS class_fixture, cfg.fixture AS config_fixture,cfg.id AS config_id,cfg.payload,cfg.opens_at,cfg.closes_at,
 (SELECT opens_at FROM assessment_configs WHERE run_id=e.research_run_id AND phase='POST') AS post_opens,
 (SELECT mode FROM database_environment WHERE id=1) AS mode,
 clock_timestamp() AS now FROM enrollments e JOIN accounts a ON a.id=e.account_id AND a.enabled AND a.role='STUDENT' JOIN classes cl ON cl.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id
 LEFT JOIN learning_configs cfg ON cfg.run_id=e.research_run_id WHERE e.id=$1 AND e.account_id=$2 FOR UPDATE OF e`,
    [enrollmentId, identity.id],
  );
  const row = q.rows[0];
  if (!row) throw new AppError("NOT_FOUND", 404);
  if (
    row.mode !== env.APP_MODE ||
    row.is_fixture !== row.run_fixture ||
    row.account_fixture !== row.run_fixture ||
    row.class_fixture !== row.run_fixture ||
    row.config_fixture !== row.run_fixture ||
    row.study_group !== "EXPERIMENTAL" ||
    !row.payload
  )
    throw new AppError("LEARNING_BLOCKED", 409);
  row.now = (await c.query("SELECT clock_timestamp() AS now")).rows[0].now;
  const parsed = packageSchema.safeParse(row.payload);
  if (!parsed.success || parsed.data.fixture !== row.run_fixture)
    throw new AppError("LEARNING_BLOCKED", 409);
  const pack = parsed.data;
  const writable =
    row.now >= row.opens_at &&
    row.now < row.closes_at &&
    (!row.post_opens || row.now < row.post_opens);
  return { ...row, pack, writable } as {
    config_id: string;
    pack: LearningPackage;
    now: Date;
    writable: boolean;
  };
}

export async function dialogueReadiness(
  c: PoolClient,
  runId: string,
  pack: LearningPackage,
) {
  if (pack.fixture)
    return { ready: true, reason: "Dialog uji sintetis tersedia." };
  const row = (
    await c.query(
      `SELECT dc.payload,b.index_id,i.fixture FROM research_runs r
    LEFT JOIN dialogue_configs dc ON dc.run_id=r.id LEFT JOIN run_material_indexes b ON b.run_id=r.id
    LEFT JOIN material_indexes i ON i.id=b.index_id WHERE r.id=$1`,
      [runId],
    )
  ).rows[0];
  if (!row?.index_id || row.fixture !== false)
    return {
      ready: false,
      reason:
        "Dialog menunggu indeks materi non-fixture yang terikat pada run.",
    };
  const cfg = dialogueConfigSchema.safeParse(row.payload);
  if (
    !cfg.success ||
    cfg.data.fixture ||
    cfg.data.indexId !== row.index_id ||
    cfg.data.rubricVersion !== pack.version
  )
    return {
      ready: false,
      reason:
        "Dialog menunggu konfigurasi model, naskah dan rujukan yang kompatibel.",
    };
  return {
    ready: true,
    reason:
      "Dialog tersedia sesuai sumber dan naskah; jawaban belum dapat dinilai.",
  };
}

async function view(
  c: PoolClient,
  row: Row,
  writable: boolean,
  pack: LearningPackage,
): Promise<LearningView> {
  const s = row.state,
    p = row.plan[s.conceptIndex],
    budget = budgetFor(s, row.plan),
    qid = questionId(s, row.plan);
  const events = await c.query(
    "SELECT payload,created_at FROM learning_events WHERE session_id=$1 AND payload->>'action'='submit' ORDER BY revision DESC LIMIT 100",
    [row.id],
  );

  const run = (
    await c.query("SELECT research_run_id FROM enrollments WHERE id=$1", [
      row.enrollment_id,
    ])
  ).rows[0];
  const dialogue = await dialogueReadiness(c, run.research_run_id, pack);
  return {
    dialogueReady: dialogue.ready,
    dialogueReason: dialogue.reason,
    investigation:
      s.stage === "INVESTIGATION" && pack.fixture
        ? investigationView(
            s.investigations?.[scopeKey(s, row.plan)],
            p.concept,
            pack.media ?? {},
          )
        : null,
    id: row.id,
    revision: row.revision,
    fixture: pack.fixture,
    writable:
      writable &&
      s.status === "IN_PROGRESS" &&
      (pack.fixture || !!pack.prompts?.[qid]),
    evaluatorAvailable: pack.fixture,
    evaluationReason: pack.fixture
      ? "Evaluator sintetis khusus uji alur."
      : "Evaluator jawaban bebas belum disetujui. Bukti disimpan tanpa meloloskan tahap atau menambah bantuan.",
    status: s.status,
    concept: conceptNames[p.concept],
    stage: s.stage,
    targetNumber: s.targetIndex + 1,
    questionId: qid,
    prompt: pack.fixture
      ? "FIXTURE SINTETIS — isi bukti uji alur. Teks 'keliru', 'lemah', 'ambigu', 'tidak relevan' adalah kosakata evaluator uji, bukan penilaian bahasa alami atau materi fisika."
      : (pack.prompts?.[qid] ??
        "Pertanyaan kegiatan belum dikonfigurasi; hubungi pengelola."),
    fields: fields[s.stage],
    draft: s.draft,
    feedback: !writable
      ? "Jadwal belajar ditutup atau posttest sudah dibuka. Data tersimpan; tidak ada perpanjangan otomatis."
      : s.feedback,
    clarifications: budget.clarifications[qid] ?? 0,
    hints: budget.hints,
    explanationShown: budget.explanationShown,
    history: events.rows.reverse().map((e) => ({
      at: e.created_at.toISOString(),
      stage: e.payload.stage,
      feedback: e.payload.feedback,
      evidence: e.payload.evidence,
    })),
  };
}

export async function startLearning(
  db: Database,
  env: Environment,
  identity: Identity | null,
  enrollmentId: string,
) {
  const a = actor(identity, env);
  return transaction(db, async (c) => {
    const ctx = await context(c, enrollmentId, a, env);
    const existing = (
      await c.query<Row>(
        "SELECT * FROM learning_sessions WHERE enrollment_id=$1 FOR UPDATE",
        [enrollmentId],
      )
    ).rows[0];
    if (existing) return view(c, existing, ctx.writable, ctx.pack);
    if (!ctx.writable) throw new AppError("LEARNING_BLOCKED", 409);
    const pre = (
      await c.query(
        `SELECT a.id,a.results,i.fixture FROM assessment_attempts a JOIN instrument_versions i ON i.id=a.instrument_id WHERE a.enrollment_id=$1 AND a.phase='PRE' AND a.status<>'OPEN'`,
        [enrollmentId],
      )
    ).rows[0];
    // Real owner drafts cannot silently receive synthetic remediation priorities/material.
    if (!pre?.results || pre.fixture !== ctx.pack.fixture)
      throw new AppError("LEARNING_BLOCKED", 409);
    let plan: ConceptPlan[];
    try {
      plan = buildPlan(pre.results as Results, ctx.pack);
    } catch {
      throw new AppError("LEARNING_BLOCKED", 409);
    }
    const state = initialState(plan, ctx.now.toISOString());
    if (!ctx.pack.fixture) {
      if (!ctx.pack.prompts?.[questionId(state, plan)])
        throw new AppError("LEARNING_BLOCKED", 409);
      state.feedback =
        "Bahan non-fixture untuk DEVELOPMENT. Bukti dapat disimpan; evaluator belum tersedia dan tahap tidak otomatis diloloskan.";
    }
    const row = (
      await c.query<Row>(
        "INSERT INTO learning_sessions(enrollment_id,pretest_id,config_id,plan,state,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING *",
        [
          enrollmentId,
          pre.id,
          ctx.config_id,
          JSON.stringify(plan),
          JSON.stringify(state),
          ctx.now,
        ],
      )
    ).rows[0];
    return view(c, row, true, ctx.pack);
  });
}

export async function accessLearning(
  db: Database,
  env: Environment,
  identity: Identity | null,
  id: string,
  input?: LearningCommand,
) {
  const a = actor(identity, env);
  const command = input ? commandSchema.parse(input) : undefined;
  return transaction(db, async (c) => {
    const owner = (
      await c.query(
        "SELECT s.enrollment_id FROM learning_sessions s JOIN enrollments e ON e.id=s.enrollment_id WHERE s.id=$1 AND e.account_id=$2",
        [id, a.id],
      )
    ).rows[0];
    if (!owner) throw new AppError("NOT_FOUND", 404);
    const ctx = await context(c, owner.enrollment_id, a, env);
    const row = (
      await c.query<Row>(
        "SELECT * FROM learning_sessions WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!command) return view(c, row, ctx.writable, ctx.pack);
    const hash = createHash("sha256")
      .update(JSON.stringify(command))
      .digest("hex");
    const prior = (
      await c.query(
        "SELECT command_hash FROM learning_events WHERE session_id=$1 AND command_id=$2",
        [id, command.commandId],
      )
    ).rows[0];
    if (prior) {
      if (prior.command_hash !== hash)
        throw new AppError("REVISION_CONFLICT", 409);
      return view(c, row, ctx.writable, ctx.pack);
    }
    if (!ctx.writable || row.state.status !== "IN_PROGRESS")
      throw new AppError("LEARNING_BLOCKED", 409);
    if (
      command.revision !== row.revision ||
      command.questionId !== questionId(row.state, row.plan)
    )
      throw new AppError("REVISION_CONFLICT", 409);
    const before = structuredClone(row.state),
      time = ctx.now.toISOString();
    let result: ReturnType<typeof transition> | undefined;
    if (!ctx.pack.fixture) {
      if (command.action === "media" || !ctx.pack.prompts?.[command.questionId])
        throw new AppError("LEARNING_BLOCKED", 409);
      row.state.draft = command.evidence;
      row.state.feedback =
        command.action === "submit"
          ? "Bukti tersimpan. Belum dapat dinilai: evaluator belum disetujui. Tahap dan kuota bantuan tidak berubah."
          : "Isian tersimpan di server. Evaluator belum tersedia.";
    } else if (command.action === "media") {
      if (row.state.stage !== "INVESTIGATION")
        throw new AppError("LEARNING_BLOCKED", 409);
      const scope = scopeKey(row.state, row.plan),
        concept = row.plan[row.state.conceptIndex].concept;
      row.state.investigations ??= {};
      row.state.investigations[scope] = applyMedia(
        row.state.investigations[scope],
        concept,
        ctx.pack.media ?? {},
        command.media,
        time,
      );
      row.state.feedback =
        "Bukti alat/media tersimpan. Analisis memerlukan data lengkap dan bukti pemutaran video.";
    } else if (row.state.stage === "INVESTIGATION") {
      if (command.action !== "submit" || Object.keys(command.evidence).length)
        throw new AppError("INVALID_INPUT", 400);
      const b =
        row.state.investigations?.[scopeKey(row.state, row.plan)]?.active;
      if (!investigationComplete(b))
        throw new AppError("LEARNING_BLOCKED", 409);
      const evidence = {
        control: b!.control,
        observations: b!.rows.map((r) => ({
          x: r.x,
          y: r.y,
          unitX: r.unitX,
          unitY: r.unitY,
        })),
      };
      const range =
        b!.source === "simulation"
          ? { min: b!.a1!, max: 500, unitX: "cm²", unitY: "N" }
          : ctx.pack.range;
      result = transition(
        row.state,
        row.plan,
        { ...ctx.pack, range },
        evidence,
        {
          assessment: "CORRECT",
          missing: [],
          sourceIds: [ctx.pack.version],
          needsReview: false,
        },
        time,
        true,
      );
      row.state = result.state;
    } else if (command.action === "save") row.state.draft = command.evidence;
    else {
      const evaluation = evaluateFixture(
        row.state.stage,
        command.evidence,
        ctx.pack,
        env.APP_MODE,
      );
      // Free-text evaluation remains DEVELOPMENT-only; media uses persisted server evidence.
      result = transition(
        row.state,
        row.plan,
        ctx.pack,
        command.evidence,
        evaluation,
        time,
        false,
      );
      row.state = result.state;
    }
    const changed = (
      await c.query<Row>(
        "UPDATE learning_sessions SET state=$2,revision=revision+1,updated_at=$3 WHERE id=$1 RETURNING *",
        [id, JSON.stringify(row.state), ctx.now],
      )
    ).rows[0];
    await c.query(
      "INSERT INTO learning_events(session_id,command_id,command_hash,revision,payload,created_at) VALUES($1,$2,$3,$4,$5,$6)",
      [
        id,
        command.commandId,
        hash,
        changed.revision,
        JSON.stringify({
          action: command.action,
          questionId: command.questionId,
          scope: scopeKey(before, row.plan),
          stage: before.stage,
          stageEnteredAt: before.stageEnteredAt,
          at: time,
          evidence:
            command.action === "media" ? command.media : command.evidence,
          evaluation:
            !ctx.pack.fixture && command.action === "submit"
              ? {
                  assessment: "UNASSESSABLE",
                  needsReview: true,
                  reason: "SEMANTIC_EVALUATOR_NOT_APPROVED",
                }
              : (result?.evaluation ?? null),
          outcome: result?.outcome ?? null,
          from: {
            concept: before.conceptIndex,
            target: before.targetIndex,
            stage: before.stage,
          },
          to: {
            concept: row.state.conceptIndex,
            target: row.state.targetIndex,
            stage: row.state.stage,
          },
          feedback: row.state.feedback,
          evaluatorVersion: ctx.pack.version,
          fixture: ctx.pack.fixture,
        }),
        ctx.now,
      ],
    );
    return view(c, changed, true, ctx.pack);
  });
}

export async function listLearning(
  db: Database,
  env: Environment,
  identity: Identity | null,
) {
  const a = actor(identity, env);
  return transaction(db, async (c) => {
    const rows = await c.query(
      `SELECT e.id,cl.code,e.study_group,e.is_fixture,r.is_fixture AS run_fixture,ac.is_fixture AS account_fixture,
       cl.is_fixture AS class_fixture,cfg.fixture AS config_fixture,cfg.payload,cfg.opens_at,cfg.closes_at,
       pre.results,iv.fixture AS instrument_fixture,s.id AS session_id,
       (SELECT opens_at FROM assessment_configs WHERE run_id=r.id AND phase='POST') AS post_opens,
       (SELECT mode FROM database_environment WHERE id=1) AS mode,
       clock_timestamp() AS now
       FROM enrollments e JOIN accounts ac ON ac.id=e.account_id AND ac.enabled
       JOIN classes cl ON cl.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id
       LEFT JOIN learning_configs cfg ON cfg.run_id=r.id
       LEFT JOIN assessment_attempts pre ON pre.enrollment_id=e.id AND pre.phase='PRE' AND pre.status<>'OPEN'
       LEFT JOIN instrument_versions iv ON iv.id=pre.instrument_id
       LEFT JOIN learning_sessions s ON s.enrollment_id=e.id
       WHERE e.account_id=$1 ORDER BY cl.code`,
      [a.id],
    );
    return rows.rows.map((r) => {
      let reason = "";
      const pack = packageSchema.safeParse(r.payload);
      if (r.mode !== env.APP_MODE) reason = "Mode database tidak sesuai.";
      else if (
        [r.is_fixture, r.account_fixture, r.class_fixture].some(
          (f) => f !== r.run_fixture,
        )
      )
        reason = "Akun, kelas dan run tidak kompatibel; hubungi pengelola.";
      else if (r.study_group !== "EXPERIMENTAL")
        reason = "Kegiatan kelompok kontrol belum diizinkan.";
      else if (
        !pack.success ||
        r.config_fixture !== r.run_fixture ||
        pack.data.fixture !== r.run_fixture
      )
        reason =
          "Paket pembelajaran kompatibel dan jadwal belum dikonfigurasi.";
      else if (!r.results || r.instrument_fixture !== r.run_fixture)
        reason =
          "Selesaikan pretest dengan instrumen kompatibel terlebih dahulu.";
      else {
        try {
          buildPlan(r.results, pack.data);
        } catch {
          reason = "Pemetaan target belum lengkap; hubungi pengelola.";
        }
        if (
          !reason &&
          !r.session_id &&
          (r.now < r.opens_at ||
            r.now >= r.closes_at ||
            (r.post_opens && r.now >= r.post_opens))
        )
          reason = "Jadwal belajar ditutup atau posttest sudah dibuka.";
      }
      return {
        enrollmentId: r.id as string,
        classCode: r.code as string,
        fixture: r.run_fixture as boolean,
        ready: !reason,
        reason:
          reason ||
          (r.run_fixture
            ? "Uji kegiatan sintetis tersedia."
            : "Bukti dapat disimpan. Evaluator belum tersedia; tahap tidak otomatis diloloskan."),
      };
    });
  });
}

// Shared authorization/window/state snapshot for chat. Caller owns the short transaction.
export async function learningDialogueContext(
  c: PoolClient,
  env: Environment,
  identity: Identity | null,
  id: string,
) {
  const a = actor(identity, env);
  const owner = (
    await c.query(
      "SELECT s.enrollment_id,e.research_run_id FROM learning_sessions s JOIN enrollments e ON e.id=s.enrollment_id JOIN accounts a ON a.id=e.account_id WHERE s.id=$1 AND e.account_id=$2 AND a.enabled AND a.role='STUDENT'",
      [id, a.id],
    )
  ).rows[0];
  if (!owner) throw new AppError("NOT_FOUND", 404);
  const ctx = await context(c, owner.enrollment_id, a, env);
  const row = (
    await c.query<Row>(
      "SELECT * FROM learning_sessions WHERE id=$1 FOR UPDATE",
      [id],
    )
  ).rows[0];
  return {
    actor: a,
    row,
    runId: owner.research_run_id as string,
    concept: row.plan[row.state.conceptIndex].concept,
    qid: questionId(row.state, row.plan),
    scope: scopeKey(row.state, row.plan),
    budget: budgetFor(row.state, row.plan),
    writable: ctx.writable && row.state.status === "IN_PROGRESS",
    fixture: ctx.pack.fixture,
    dialogue: await dialogueReadiness(c, owner.research_run_id, ctx.pack),
    rubricVersion: ctx.pack.version,
  };
}
