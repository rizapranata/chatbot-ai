import { validationBasis } from "../research/validation";
import { studentEnrollment } from "../auth/student-access";
import { assertConfiguration, configurationState } from "../run-readiness/core";
import { developmentInstrumentAllowed } from "./admin";
import { treatmentSnapshot, type TreatmentSnapshot } from "./posttest-policy";
import { randomInt, randomBytes } from "node:crypto";
import { approvedProtocol, seededOrder, type OptionOrder } from "../research/protocol";
import type { PoolClient } from "pg";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { AppError } from "../http/errors";
import { requireIdentity, type Identity } from "../auth/identity";
import {
  complete,
  type AttemptView,
  type Command,
  type Phase,
  type TierResponse,
  type AssessmentEntry,
} from "../../features/assessment/contracts";
import { type Instrument } from "./instrument";
import {
  learningPlan,
  score,
  type Results,
  type ScoringVersion,
} from "./scoring";

export type Row = {
  protocol_version?: string | null;
  shuffle_seed?: string | null;
  option_order?: OptionOrder;
  treatment_snapshot?: TreatmentSnapshot | null;
  scoring_version: ScoringVersion;
  id: string;
  enrollment_id: string;
  phase: Phase;
  instrument_id: string;
  item_order: string[];
  responses: Record<string, TierResponse>;
  current_index: number;
  revision: number;
  started_at: Date;
  deadline: Date;
  status: AttemptView["status"];
  results: Results | null;
  finalized_at: Date | null;
  payload: Instrument;
};

export async function transaction<T>(
  db: Database,
  fn: (c: PoolClient) => Promise<T>,
): Promise<T> {
  const c = await db.pool.connect();
  try {
    await c.query("BEGIN");
    // Match account provisioning order; acquire before any enrollment/session lock.
    // DB statement guards use the same membership mutex for direct SQL writers.
    await c.query("SELECT pg_advisory_xact_lock(872110)");
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    const v = await fn(c);
    await c.query("COMMIT");
    return v;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

export function student(identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  return actor;
}

export async function mode(c: PoolClient, env: Environment) {
  const r = await c.query("SELECT mode FROM database_environment WHERE id=1");
  if (r.rows[0]?.mode !== env.APP_MODE)
    throw new AppError("SERVICE_UNAVAILABLE", 503);
  // Research activation/release requires unresolved content/protocol gates, not a flag bypass.
  if (env.APP_MODE !== "DEVELOPMENT")
    throw new AppError("ASSESSMENT_BLOCKED", 409);
}

export async function now(c: PoolClient): Promise<Date> {
  return (await c.query("SELECT clock_timestamp() AS now")).rows[0].now;
}

export function shuffled(
  ids: string[],
  previous?: string[],
  groups: string[][] = [],
) {
  const grouped = new Set(groups.flat());
  const blocks = [
    ...groups.map((g) => [...g]),
    ...ids.filter((id) => !grouped.has(id)).map((id) => [id]),
  ];
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  if (
    previous &&
    blocks.flat().every((v, i) => v === previous[i]) &&
    blocks.length > 1
  )
    [blocks[0], blocks[1]] = [blocks[1], blocks[0]];
  return blocks.flat();
}

export async function finish(
  c: PoolClient,
  row: Row,
  status: "SUBMITTED" | "TIMED_OUT",
  time: Date,
  table: "assessment_attempts" | "followup_attempts" = "assessment_attempts",
) {
  const result = score(row.payload, row.responses, row.scoring_version);
  const changed = await c.query(
    `UPDATE ${table} SET status=$2,results=$3::jsonb,finalized_at=$4,revision=revision+1 WHERE id=$1 RETURNING *`,
    [
      row.id,
      status,
      JSON.stringify(result),
      status === "TIMED_OUT" ? row.deadline : time,
    ],
  );
  return { ...row, ...changed.rows[0], payload: row.payload } as Row;
}

export async function expire(
  c: PoolClient,
  row: Row,
  time: Date,
  table: "assessment_attempts" | "followup_attempts" = "assessment_attempts",
) {
  return row.status === "OPEN" && time >= row.deadline
    ? finish(c, row, "TIMED_OUT", time, table)
    : row;
}

export function view(row: Row, time: Date): AttemptView {
  const open = row.status === "OPEN";
  return {
    ...(row.phase === "POST" && row.treatment_snapshot
      ? { treatmentComplete: row.treatment_snapshot.treatment_complete }
      : {}),
    id: row.id,
    phase: row.phase,
    status: row.status,
    revision: row.revision,
    deadline: row.deadline.toISOString(),
    serverNow: time.toISOString(),
    currentIndex: row.current_index,
    fixture: row.payload.fixture,
    instrumentStatus: row.payload.status,
    validationBasis: validationBasis(row.payload.validation),
    resultsRestricted: row.phase === "PRE" && approvedProtocol(row.protocol_version),
    // Never serialize key, correct flags, categories, subtypes, private results or validation metadata.
    items: open
      ? row.item_order.map((id) => {
          const i = row.payload.items.find((x) => x.id === id)!;
          const ref = row.payload.items.find(
            (x) => x.id === i.referencesItemId,
          );
          return {
            id: i.id,
            prompt: i.prompt,
            ...(i.sourceNumber ? { sourceNumber: i.sourceNumber } : {}),
            ...(ref
              ? {
                  reference: {
                    sourceNumber: ref.sourceNumber!,
                    prompt: ref.prompt,
                  },
                }
              : {}),
            answers: (row.option_order?.[id]?.answers ?? i.answers.map(o => o.id)).map(id => {
              const o = i.answers.find(o => o.id === id)!; return { id: o.id, text: o.text };
            }),
            reasons: (row.option_order?.[id]?.reasons ?? i.reasons.map(o => o.id)).map(id => {
              const o = i.reasons.find(o => o.id === id)!; return { id: o.id, text: o.text };
            }),
          };
        })
      : [],
    responses: open ? row.responses : {},
    plan: row.results && !approvedProtocol(row.protocol_version) ? learningPlan(row.results) : [],
  };
}

async function owned(c: PoolClient, id: string, actor: Identity) {
  const r = await c.query<Row>(
    `SELECT a.*,i.payload FROM assessment_attempts a JOIN enrollments e ON e.id=a.enrollment_id JOIN instrument_versions i ON i.id=a.instrument_id WHERE a.id=$1 AND e.account_id=$2 FOR UPDATE OF a`,
    [id, actor.id],
  );
  if (!r.rows[0]) throw new AppError("NOT_FOUND", 404);
  const row = r.rows[0];
  const membership = await studentEnrollment(c, row.enrollment_id, actor);
  if (!membership.run_fixture) {
    const cfg = (
      await c.query(
        "SELECT * FROM assessment_configs WHERE run_id=$1 AND phase=$2",
        [membership.research_run_id, row.phase],
      )
    ).rows[0];
    if (
      !cfg ||
      cfg.instrument_id !== row.instrument_id ||
      !developmentInstrumentAllowed(
        false,
        row.payload,
        cfg.allow_owner_draft,
        row.phase,
      )
    )
      throw new AppError("ASSESSMENT_BLOCKED", 409);
  }
  return row;
}

export async function accessAttempt(
  db: Database,
  env: Environment,
  identity: Identity | null,
  id: string,
  command?: Command,
) {
  const actor = student(identity);
  return transaction(db, async (c) => {
    await mode(c, env);
    let row = await owned(c, id, actor);
    const time = await now(c);
    row = await expire(c, row, time);
    return applyAttemptCommand(c, row, time, command);
  });
}

export async function applyAttemptCommand(
  c: PoolClient,
  row: Row,
  time: Date,
  command?: Command,
  table: "assessment_attempts" | "followup_attempts" = "assessment_attempts",
) {
  if (!command || row.status !== "OPEN") return view(row, time);
  if (command.revision !== row.revision)
    throw new AppError("REVISION_CONFLICT", 409);
  if (command.action === "submit") {
    if (!row.item_order.every((id) => complete(row.responses[id])))
      throw new AppError("INCOMPLETE_RESPONSE", 422);
    return view(await finish(c, row, "SUBMITTED", time, table), time);
  }
  if (command.action === "navigate") {
    if (
      command.index !== row.current_index &&
      !complete(row.responses[row.item_order[row.current_index]])
    )
      throw new AppError("INCOMPLETE_RESPONSE", 422);
    if (command.index >= row.item_order.length)
      throw new AppError("INVALID_INPUT", 400);
    row.current_index = command.index;
  } else {
    if (command.itemId !== row.item_order[row.current_index])
      throw new AppError("REVISION_CONFLICT", 409);
    const item = row.payload.items.find((i) => i.id === command.itemId)!;
    if (
      (command.response.answer !== null &&
        !item.answers.some((o) => o.id === command.response.answer)) ||
      (command.response.reason !== null &&
        !item.reasons.some((o) => o.id === command.response.reason))
    )
      throw new AppError("INVALID_INPUT", 400);
    row.responses = { ...row.responses, [command.itemId]: command.response };
  }
  const updated = await c.query(
    `UPDATE ${table} SET responses=$2::jsonb,current_index=$3,revision=revision+1 WHERE id=$1 RETURNING *`,
    [row.id, JSON.stringify(row.responses), row.current_index],
  );
  return view({ ...row, ...updated.rows[0], payload: row.payload }, time);
}

export async function startAttempt(
  db: Database,
  env: Environment,
  identity: Identity | null,
  enrollmentId: string,
  phase: Phase,
) {
  const actor = student(identity);
  return transaction(db, async (c) => {
    await mode(c, env);
    const membership = (
      await c.query(
        `SELECT e.*,r.protocol_version,r.is_fixture AS run_fixture,ac.is_fixture AS account_fixture,cl.is_fixture AS class_fixture FROM enrollments e JOIN accounts ac ON ac.id=e.account_id AND ac.enabled AND ac.role='STUDENT' JOIN classes cl ON cl.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id WHERE e.id=$1 AND e.account_id=$2 FOR UPDATE OF e`,
        [enrollmentId, actor.id],
      )
    ).rows[0];
    if (!membership) throw new AppError("NOT_FOUND", 404);
    if (
      membership.is_fixture !== membership.run_fixture ||
      membership.account_fixture !== membership.run_fixture ||
      membership.class_fixture !== membership.run_fixture
    )
      throw new AppError("ASSESSMENT_BLOCKED", 409);
    await studentEnrollment(c, enrollmentId, actor);
    const existing = (
      await c.query(
        "SELECT id FROM assessment_attempts WHERE enrollment_id=$1 AND phase=$2",
        [enrollmentId, phase],
      )
    ).rows[0];
    if (existing) {
      const row = await owned(c, existing.id, actor);
      const time = await now(c);
      return view(await expire(c, row, time), time);
    }
    await assertConfiguration(c, membership.research_run_id, "assessment", membership.class_id);
    const config = (
      await c.query(
        `SELECT cfg.*,i.payload FROM class_assessment_configs cfg JOIN instrument_versions i ON i.id=cfg.instrument_id WHERE cfg.run_id=$1 AND cfg.phase=$2 AND cfg.class_id=$3`,
        [membership.research_run_id, phase, membership.class_id],
      )
    ).rows[0];
    const time = await now(c);
    if (
      !config || !config.opens_at || !config.closes_at ||
      !developmentInstrumentAllowed(
        membership.run_fixture,
        config.payload,
        config.allow_owner_draft,
        phase,
      ) ||
      (config.payload.form && config.payload.form.phase !== phase) ||
      time < config.opens_at ||
      time >= config.closes_at
    )
      throw new AppError("ASSESSMENT_BLOCKED", 409);
    if (phase === "POST") {
      const release = (
        await c.query(
          "SELECT * FROM posttest_releases WHERE class_id=$1 AND config_id=$2",
          [membership.class_id, config.id],
        )
      ).rows[0];
      if (!release || time < release.opens_at || time >= release.closes_at)
        throw new AppError("ASSESSMENT_BLOCKED", 409);
      config.opens_at = release.opens_at;
      config.closes_at = release.closes_at;
    }
    let previous: string[] | undefined;
    if (phase === "POST") {
      const pre = (
        await c.query(
          "SELECT id FROM assessment_attempts WHERE enrollment_id=$1 AND phase='PRE'",
          [enrollmentId],
        )
      ).rows[0];
      if (!pre) throw new AppError("ASSESSMENT_BLOCKED", 409);
      const row = await expire(c, await owned(c, pre.id, actor), time);
      if (row.status === "OPEN") throw new AppError("ASSESSMENT_BLOCKED", 409);
      previous = row.item_order;
      if (config.payload.form || row.payload.form) {
        if (
          !config.payload.form ||
          !row.payload.form ||
          config.payload.form.pairId !== row.payload.form.pairId ||
          config.payload.form.phase !== "POST" ||
          row.payload.form.phase !== "PRE"
        )
          throw new AppError("ASSESSMENT_BLOCKED", 409);
        if (
          config.instrument_id === row.instrument_id ||
          row.payload.items.some(
            (i) =>
              config.payload.items.find(
                (j: Instrument["items"][number]) => j.id === i.id,
              )?.prompt === i.prompt,
          )
        )
          throw new AppError("ASSESSMENT_BLOCKED", 409);
      }
      // Parallel forms use stable item-slot IDs/concept mapping, not an arbitrary positional comparison.
      if (
        !row.payload.items.every((i) =>
          config.payload.items.some(
            (j: Instrument["items"][number]) =>
              i.id === j.id &&
              i.concept === j.concept &&
              i.sourceNumber === j.sourceNumber,
          ),
        )
      )
        throw new AppError("ASSESSMENT_BLOCKED", 409);
    }
    const seed = approvedProtocol(membership.protocol_version) ? randomBytes(32).toString("hex") : null;
    let order = shuffled(
      (config.payload as Instrument).items.map((i) => i.id),
      previous,
      config.payload.form?.consecutiveGroups,
    );
    const options: OptionOrder = {};
    if (seed) {
      const pack = config.payload as Instrument, groups = pack.form?.consecutiveGroups ?? [];
      const grouped = new Set(groups.flat());
      const blocks = [...groups, ...pack.items.filter(i => !grouped.has(i.id)).map(i => [i.id])];
      let keys = seededOrder(blocks.map((_,i) => String(i)), seed, `${phase}:items`);
      if (previous && keys.flatMap(k => blocks[Number(k)]).every((id,i) => previous![i] === id))
        keys = [...keys.slice(1), keys[0]];
      order = keys.flatMap(k => blocks[Number(k)]);
      for (const item of pack.items) options[item.id] = {
        answers: seededOrder(item.answers.map(o => o.id), seed, `${phase}:${item.id}:answers`),
        reasons: seededOrder(item.reasons.map(o => o.id), seed, `${phase}:${item.id}:reasons`),
      };
    }
    const deadline = new Date(
      Math.min(
        time.getTime() + config.duration_seconds * 1000,
        config.closes_at.getTime(),
      ),
    );
    const learning =
      phase === "POST"
        ? (
            await c.query(
              "SELECT plan,state FROM learning_sessions WHERE enrollment_id=$1",
              [enrollmentId],
            )
          ).rows[0]
        : null;
    const snapshot =
      phase === "POST"
        ? treatmentSnapshot(
            learning?.plan ?? null,
            learning?.state ?? null,
            time.toISOString(),
          )
        : null;
    const inserted = await c.query(
      `INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,started_at,deadline,treatment_snapshot,protocol_version,shuffle_seed,option_order) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb) RETURNING *`,
      [
        enrollmentId,
        phase,
        config.instrument_id,
        JSON.stringify(order),
        time,
        deadline,
        JSON.stringify(snapshot),
        membership.protocol_version ?? null,
        seed,
        JSON.stringify(options),
      ],
    );
    return view({ ...inserted.rows[0], payload: config.payload }, time);
  });
}

export async function listAssessments(
  db: Database,
  env: Environment,
  identity: Identity | null,
): Promise<AssessmentEntry[]> {
  const actor = student(identity);
  // Access checks also close expired owned attempts, even if the worker was temporarily offline.
  const ids = await db.pool.query(
    "SELECT a.id FROM assessment_attempts a JOIN enrollments e ON e.id=a.enrollment_id WHERE e.account_id=$1 AND a.status='OPEN'",
    [actor.id],
  );
  for (const row of ids.rows) await accessAttempt(db, env, actor, row.id);
  return transaction(db, async (c) => {
    await mode(c, env);
    const rows = await c.query(
      `SELECT e.class_id,e.research_run_id,r.protocol_version,r.is_fixture AS run_fixture,e.id AS enrollment_id,COALESCE(c.name,c.code) AS class_code,r.code AS run_code,p.phase,a.id AS attempt_id,a.status,
   cfg.opens_at,cfg.closes_at,clock_timestamp() AS checked_at,
   coalesce(jsonb_array_length(a.item_order),jsonb_array_length(i.payload->'items')) AS item_count,
   i.fixture AS instrument_fixture,i.status AS instrument_status,
   EXISTS(SELECT 1 FROM assessment_attempts pre WHERE pre.enrollment_id=e.id AND pre.phase='PRE' AND pre.status<>'OPEN') AS pre_complete,
   (SELECT rel.opens_at FROM posttest_releases rel WHERE rel.class_id=e.class_id AND rel.config_id=cfg.id) AS released_opens,
   (SELECT rel.closes_at FROM posttest_releases rel WHERE rel.class_id=e.class_id AND rel.config_id=cfg.id) AS released_closes,
   (c.research_run_id=e.research_run_id AND ac.role='STUDENT' AND e.is_fixture=r.is_fixture AND c.is_fixture=r.is_fixture AND ac.is_fixture=r.is_fixture AND ac.enabled AND ((i.fixture AND r.is_fixture) OR (NOT i.fixture AND NOT r.is_fixture AND i.status='VALIDATED') OR (NOT i.fixture AND cfg.allow_owner_draft AND i.status='DRAFT' AND i.payload->'form'->>'phase'=p.phase)) AND clock_timestamp()>=cfg.opens_at AND clock_timestamp()<cfg.closes_at AND
     (p.phase='PRE' OR (EXISTS(SELECT 1 FROM posttest_releases rel WHERE rel.class_id=e.class_id AND rel.config_id=cfg.id AND clock_timestamp()>=rel.opens_at AND clock_timestamp()<rel.closes_at) AND EXISTS(SELECT 1 FROM assessment_attempts pre WHERE pre.enrollment_id=e.id AND pre.phase='PRE' AND pre.status<>'OPEN')))) AS ready
   FROM enrollments e JOIN accounts ac ON ac.id=e.account_id JOIN classes c ON c.id=e.class_id JOIN research_runs r ON r.id=e.research_run_id
   CROSS JOIN (VALUES ('PRE'),('POST')) AS p(phase)
   LEFT JOIN class_assessment_configs cfg ON cfg.run_id=r.id AND cfg.class_id=e.class_id AND cfg.phase=p.phase
   LEFT JOIN instrument_versions i ON i.id=cfg.instrument_id
   LEFT JOIN assessment_attempts a ON a.enrollment_id=e.id AND a.phase=p.phase
   WHERE e.account_id=$1 ORDER BY r.code,c.code,p.phase DESC`,
      [actor.id],
    );
    for (const r of rows.rows) {
      if (!r.run_fixture)
        r.ready =
          r.ready &&
          (await configurationState(c, r.research_run_id, r.class_id)).assessmentReady;
      if (r.ready) {
        try {
          await studentEnrollment(c, r.enrollment_id, actor);
        } catch (error) {
          if (!(error instanceof AppError)) throw error;
          r.ready = false;
        }
      }
    }
    return rows.rows.map((r) => ({
      itemCount: r.item_count ?? null,
      fixture: r.instrument_fixture ?? false,
      instrumentStatus: r.instrument_status ?? null,
      enrollmentId: r.enrollment_id,
      classCode: r.class_code,
      runCode: r.run_code,
      resultsRestricted: r.phase === "PRE" && approvedProtocol(r.protocol_version),
      phase: r.phase,
      attemptId: r.attempt_id,
      status: r.status,
      opensAt: [r.opens_at, r.phase === "POST" ? r.released_opens : null]
        .filter((date): date is Date => date instanceof Date)
        .sort((a, b) => b.getTime() - a.getTime())[0]?.toISOString() ?? null,
      released: r.phase === "PRE" || !!r.released_opens,
      closesAt: [r.closes_at, r.phase === "POST" ? r.released_closes : null]
        .filter((date): date is Date => date instanceof Date)
        .sort((a, b) => a.getTime() - b.getTime())[0]?.toISOString() ?? null,
      serverNow: r.checked_at.toISOString(),
      ready: !!r.ready,
      reason: r.ready
        ? "Jadwal tes terbuka."
        : !r.opens_at || !r.closes_at
          ? "Kelas belum dijadwalkan untuk tes ini."
          : r.phase === "POST" && !r.pre_complete
          ? "Selesaikan pretest terlebih dahulu."
          : r.phase === "PRE" && (!r.opens_at || r.checked_at < r.opens_at)
            ? "Pretest belum dibuka."
            : r.phase === "PRE" && r.checked_at >= r.closes_at
              ? "Jadwal pretest telah berakhir."
              : r.phase === "POST" && (!r.released_opens || r.checked_at < r.released_opens)
                ? "Guru belum membuka jadwal posttest."
                : r.phase === "POST" && r.checked_at >= r.released_closes
                  ? "Jadwal posttest telah berakhir."
                  : "Konfigurasi tes atau keanggotaan belum memenuhi persyaratan. Hubungi pengelola.",
    }));
  });
}

export async function closeDueAttempts(db: Database, env: Environment) {
  return transaction(db, async (c) => {
    await mode(c, env);
    const rows = await c.query<Row>(
      `SELECT a.*,i.payload FROM assessment_attempts a JOIN instrument_versions i ON i.id=a.instrument_id WHERE a.status='OPEN' AND a.deadline<=clock_timestamp() ORDER BY a.deadline LIMIT 100 FOR UPDATE OF a SKIP LOCKED`,
    );
    for (const row of rows.rows)
      await finish(c, row, "TIMED_OUT", row.deadline);
    return rows.rowCount ?? 0;
  });
}
