import { studentEnrollment } from "../auth/student-access";
import { learningOverview } from "./overview";
import { approvedProtocol, insideMeeting } from "../research/protocol";
import { isDeepStrictEqual } from "node:util";
import { configurationState } from "../run-readiness/core";
import { dialogueSetup } from "../run-readiness/dialogue";
import type { Stage } from "../../features/learning/contracts";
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
  type LearningEntry,
} from "../../features/learning/contracts";
import type { PoolClient } from "pg";

type Row = {
  id: string;
  enrollment_id: string;
  config_id: string;
  pretest_id: string;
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
  await studentEnrollment(c, enrollmentId, identity);
  const q = await c.query(
    `SELECT e.*,r.is_fixture AS run_fixture,a.is_fixture AS account_fixture, cl.is_fixture AS class_fixture, cfg.fixture AS config_fixture,cfg.id AS config_id,cfg.payload,cfg.opens_at,cfg.closes_at,cfg.meeting_windows,
 (SELECT post_opens FROM class_schedules WHERE class_id=e.class_id) AS post_opens,
 (SELECT mode FROM database_environment WHERE id=1) AS mode,
 clock_timestamp() AS now FROM enrollments e JOIN accounts a ON a.id=e.account_id AND a.enabled AND a.role='STUDENT' JOIN classes cl ON cl.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id
 LEFT JOIN class_learning_configs cfg ON cfg.run_id=e.research_run_id AND cfg.class_id=e.class_id WHERE e.id=$1 AND e.account_id=$2 FOR UPDATE OF e`,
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
  const setupReady =
    row.run_fixture ||
    (await configurationState(c, row.research_run_id, row.class_id)).learningReady;
  if (!setupReady) throw new AppError("LEARNING_PACKAGE_REQUIRED", 409);
  const writable =
    setupReady && !!row.opens_at && !!row.closes_at &&
    row.now >= row.opens_at &&
    row.now < row.closes_at &&
    insideMeeting(row.now, row.meeting_windows) &&
    (!row.post_opens || row.now < row.post_opens);
  return { ...row, pack, writable } as {
    config_id: string;
    pack: LearningPackage;
    now: Date;
    writable: boolean;
  };
}

async function learningPre(
  c: PoolClient,
  enrollmentId: string,
  pack: LearningPackage,
) {
  const pre = (
    await c.query(
      `SELECT a.id,a.results,a.instrument_id,i.fixture,
      cfg.instrument_id AS configured_instrument
    FROM assessment_attempts a JOIN instrument_versions i ON i.id=a.instrument_id
    JOIN enrollments e ON e.id=a.enrollment_id
    LEFT JOIN assessment_configs cfg ON cfg.run_id=e.research_run_id AND cfg.phase='PRE'
    WHERE a.enrollment_id=$1 AND a.phase='PRE' AND a.status<>'OPEN' AND a.finalized_at IS NOT NULL`,
      [enrollmentId],
    )
  ).rows[0];
  if (
    !pre?.results ||
    pre.fixture !== pack.fixture ||
    (!pack.fixture && pre.instrument_id !== pre.configured_instrument)
  )
    throw new AppError("LEARNING_PRE_REQUIRED", 409);
  try {
    return {
      id: pre.id as string,
      plan: buildPlan(pre.results as Results, pack),
    };
  } catch {
    throw new AppError("LEARNING_PRE_REQUIRED", 409);
  }
}

async function validateSession(
  c: PoolClient,
  row: Row,
  configId: string,
  pack: LearningPackage,
) {
  const pre = await learningPre(c, row.enrollment_id, pack);
  if (
    row.config_id !== configId ||
    row.pretest_id !== pre.id ||
    !isDeepStrictEqual(row.plan, pre.plan)
  )
    throw new AppError("LEARNING_PACKAGE_REQUIRED", 409);
  // The approved non-fixture contract supports initial evidence only, even if extra
  // prompt keys are present. A prompt is not authorization for another stage.
  if (!pack.fixture) {
    const initial = initialState(pre.plan, row.state.stageEnteredAt);
    if (
      row.state.stage !== initial.stage ||
      row.state.conceptIndex !== 0 ||
      row.state.targetIndex !== 0 ||
      row.state.applicationIndex !== 0 ||
      row.state.status !== "IN_PROGRESS"
    )
      throw new AppError("LEARNING_PACKAGE_REQUIRED", 409);
  }
}

export async function dialogueReadiness(
  c: PoolClient,
  runId: string,
  pack: LearningPackage,
  qid?: string,
  stage?: Stage,
) {
  if (pack.fixture)
    return { ready: true, reason: "Dialog uji sintetis tersedia." };
  const result = await dialogueSetup(c, runId, pack.version, qid, stage);
  return { ready: result.ready, reason: result.reason };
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
  const dialogue = await dialogueReadiness(
    c,
    run.research_run_id,
    pack,
    qid,
    s.stage,
  );
  return {
    dialogueReady: dialogue.ready,
    dialogueReason: dialogue.reason,
    investigation:
      s.stage === "INVESTIGATION" && pack.fixture
        ? investigationView(
            s.investigations?.[scopeKey(s, row.plan)],
            p.concept,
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
      : s.stage === "INVESTIGATION" && pack.fixture
        ? investigationComplete(s.investigations?.[scopeKey(s, row.plan)]?.active)
          ? "Pengamatan lengkap. Kirim jawaban untuk melanjutkan ke analisis."
          : "Lengkapi minimal tiga pengamatan berbeda, lalu selesaikan pengamatan."
      : s.feedback,
    clarifications: budget.clarifications[qid] ?? 0,
    hints: budget.hints,
    explanationShown: budget.explanationShown,
    history: events.rows.reverse().map((e) => ({
      concept: e.payload.scope?.split(":")[0],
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
    if (existing) {
      await validateSession(c, existing, ctx.config_id, ctx.pack);
      return view(c, existing, ctx.writable, ctx.pack);
    }
    if (!ctx.writable) throw new AppError("LEARNING_BLOCKED", 409);
    const pre = await learningPre(c, enrollmentId, ctx.pack);
    const plan = pre.plan;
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
    await validateSession(c, row, ctx.config_id, ctx.pack);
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
      if (command.action === "media")
        throw new AppError("LEARNING_MEDIA_UNAVAILABLE", 409);
      if (!ctx.pack.prompts?.[command.questionId])
        throw new AppError("LEARNING_PACKAGE_REQUIRED", 409);
      row.state.draft = command.action === "submit" ? {} : command.evidence;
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
        "Bukti pengamatan tersimpan. Lengkapi minimal tiga pengamatan berbeda dan selesaikan pengamatan sebelum masuk ke analisis.";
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
      row.state.draft = {};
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
): Promise<LearningEntry[]> {
  const a = actor(identity, env);
  return transaction(db, async (c) => {
    const rows = await c.query(
      `SELECT e.class_id,e.research_run_id,e.id,cl.code,cl.name AS class_name,e.study_group,e.is_fixture,r.is_fixture AS run_fixture,ac.is_fixture AS account_fixture,
       cl.is_fixture AS class_fixture,cfg.fixture AS config_fixture,cfg.payload,cfg.opens_at,cfg.closes_at,cfg.meeting_windows,
       pre.results,pre.protocol_version,iv.fixture AS instrument_fixture,s.id AS session_id,
       s.plan AS session_plan,s.state AS session_state,r.code AS run_code,
       (SELECT post_opens FROM class_schedules WHERE class_id=e.class_id) AS post_opens,
       (SELECT mode FROM database_environment WHERE id=1) AS mode,
       clock_timestamp() AS now
       FROM enrollments e JOIN accounts ac ON ac.id=e.account_id AND ac.enabled
       JOIN classes cl ON cl.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id
       LEFT JOIN class_learning_configs cfg ON cfg.run_id=r.id AND cfg.class_id=e.class_id
       LEFT JOIN assessment_attempts pre ON pre.enrollment_id=e.id AND pre.phase='PRE' AND pre.status<>'OPEN'
       LEFT JOIN instrument_versions iv ON iv.id=pre.instrument_id
       LEFT JOIN learning_sessions s ON s.enrollment_id=e.id
       WHERE e.account_id=$1 ORDER BY COALESCE(NULLIF(BTRIM(cl.name), ''), cl.code),cl.id`,
      [a.id],
    );
    const setup = new Map<string, boolean>();
    for (const r of rows.rows)
      if (!r.run_fixture && !setup.has(r.class_id))
        setup.set(
          r.class_id,
          (await configurationState(c, r.research_run_id, r.class_id)).learningReady,
        );
    return Promise.all(
      rows.rows.map(async (r) => {
        let reason = "";
        let overviewPlan: ConceptPlan[] | null = null;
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
        else if (!r.run_fixture && !setup.get(r.class_id))
          reason =
            "Pasangan PRE/POST, paket atau urutan jadwal belum siap; hubungi pengelola.";
        else if (!r.results || r.instrument_fixture !== r.run_fixture)
          reason =
            "Selesaikan pretest dengan instrumen kompatibel terlebih dahulu.";
        else {
          try {
            overviewPlan = buildPlan(r.results, pack.data);
          } catch {
            reason = "Pemetaan target belum lengkap; hubungi pengelola.";
          }
          if (
            !reason &&
            !r.session_id &&
            (!r.opens_at || !r.closes_at || !insideMeeting(r.now, r.meeting_windows) || r.now < r.opens_at ||
              r.now >= r.closes_at ||
              (r.post_opens && r.now >= r.post_opens))
          )
            reason = r.opens_at && r.now < r.opens_at
              ? "Menunggu jadwal belajar dibuka."
              : r.meeting_windows?.some((w: { opensAt: string }) => Date.parse(w.opensAt) > +r.now) && (!r.post_opens || r.now < r.post_opens)
                ? "Menunggu pertemuan berikutnya."
                : "Jadwal belajar ditutup atau posttest sudah dibuka.";
        }
        if (!reason) {
          try {
            await studentEnrollment(c, r.id, a);
            await learningPre(
              c,
              r.id,
              pack.success ? pack.data : packageSchema.parse(r.payload),
            );
            if (r.session_id) {
              const session = (
                await c.query<Row>(
                  "SELECT * FROM learning_sessions WHERE id=$1",
                  [r.session_id],
                )
              ).rows[0];
              const cfg = (
                await c.query(
                  "SELECT id FROM learning_configs WHERE run_id=$1",
                  [r.research_run_id],
                )
              ).rows[0];
              await validateSession(
                c,
                session,
                cfg.id,
                packageSchema.parse(r.payload),
              );
            }
          } catch (error) {
            if (!(error instanceof AppError)) throw error;
            reason =
              "Identitas, enrollment, versi PRE atau paket sesi tidak sesuai; hubungi pengelola.";
          }
        }
        return {
          opensAt: r.opens_at?.toISOString() ?? null,
          closesAt: r.closes_at?.toISOString() ?? null,
          meetingWindows: r.meeting_windows ?? null,
          serverNow: r.now.toISOString(),
          runCode: r.run_code as string,
          sessionId: r.session_id as string | null,
          concepts: learningOverview(r.session_plan ?? overviewPlan, r.session_state ?? null, approvedProtocol(r.protocol_version)),
          canContinue: !reason && !!r.opens_at && !!r.closes_at && r.now >= r.opens_at && r.now < r.closes_at &&
            insideMeeting(r.now, r.meeting_windows) && (!r.post_opens || r.now < r.post_opens) &&
            (!r.session_state || r.session_state.status === "IN_PROGRESS"),
          enrollmentId: r.id as string,
          classCode: r.code as string,
          className: (r.class_name as string | null)?.trim() || r.code as string,
          fixture: r.run_fixture as boolean,
          ready: !reason,
          reason:
            reason ||
            (r.run_fixture
              ? "Uji kegiatan sintetis tersedia."
              : "Bukti dapat disimpan. Evaluator belum tersedia; tahap tidak otomatis diloloskan."),
        };
      }),
    );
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
  await validateSession(c, row, ctx.config_id, ctx.pack);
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
    dialogue: await dialogueReadiness(
      c,
      owner.research_run_id,
      ctx.pack,
      questionId(row.state, row.plan),
      row.state.stage,
    ),
    rubricVersion: ctx.pack.version,
  };
}
