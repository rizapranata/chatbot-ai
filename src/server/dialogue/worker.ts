import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { transaction } from "../assessment/service";
import { learningDialogueContext } from "../learning/service";
import { searchMaterials } from "../materials/retrieval";
import {
  configSchema,
  PROMPT_VERSION,
  LIMITED,
  PROCESS,
  protectedStage,
  eligibleUnits,
  validateDialogue,
  fixedDialogue,
  type Source,
} from "./policy";
import {
  formulate,
  OllamaDialog,
  type DialogModel,
  withDeadline,
} from "./ollama";
import { expireTurns } from "./service";
import { evaluateDialogueEvidence } from "./evaluation";
import type { Identity } from "../auth/identity";

export async function processOne(
  db: Database,
  env: Environment,
  model: DialogModel = new OllamaDialog(),
  parent = new AbortController().signal,
  retrieve: typeof searchMaterials = searchMaterials,
) {
  if (env.APP_MODE !== "DEVELOPMENT") return false;
  await expireTurns(db);
  const job = await transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872108)");
    if (
      (
        await c.query(
          "SELECT 1 FROM dialogue_turns WHERE status='RUNNING' LIMIT 1",
        )
      ).rowCount
    )
      return;
    return (
      await c.query(
        "UPDATE dialogue_turns SET status='RUNNING',lease_until=clock_timestamp()+interval '110 seconds' WHERE id=(SELECT id FROM dialogue_turns WHERE status='QUEUED' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *",
      )
    ).rows[0];
  });
  if (!job) return false;
  const started = Date.now(),
    abort = new AbortController();
  const stop = () => abort.abort();
  parent.addEventListener("abort", stop, { once: true });
  if (parent.aborted) stop();
  const timer = setTimeout(stop, 100000);
  let polling = false;
  const poll = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      const r = (
        await db.pool.query(
          "SELECT t.status,s.revision,a.enabled FROM dialogue_turns t JOIN learning_sessions s ON s.id=t.session_id JOIN enrollments e ON e.id=s.enrollment_id JOIN accounts a ON a.id=e.account_id WHERE t.id=$1",
          [job.id],
        )
      ).rows[0];
      if (
        !r ||
        r.status !== "RUNNING" ||
        r.revision !== job.revision ||
        !r.enabled
      )
        stop();
    } catch {
      stop();
    } finally {
      polling = false;
    }
  }, 500);
  let reply = LIMITED,
    mode = "LIMITED",
    failure: string | null = null,
    attempts = 0;
  let sources: Source[] = [],
    support: unknown[] = [],
    metadata: Record<string, unknown> = {
      promptVersion: PROMPT_VERSION,
      model: null,
      digest: null,
      indexId: null,
      scriptVersion: null,
      evaluation: evaluateDialogueEvidence(),
    };
  let identity: Identity | null = null;
  try {
    const account = (
      await db.pool.query(
        "SELECT a.id,a.role,a.username FROM accounts a JOIN enrollments e ON e.account_id=a.id JOIN learning_sessions s ON s.enrollment_id=e.id WHERE s.id=$1 AND a.enabled",
        [job.session_id],
      )
    ).rows[0];
    if (!account || Date.now() >= Date.parse(job.audit.expiresAt))
      throw new Error("Access changed");
    identity = { ...account, expiresAt: job.audit.expiresAt };
    const ctx = await transaction(db, (c) =>
      learningDialogueContext(c, env, identity, job.session_id),
    );
    if (
      !ctx.writable ||
      !ctx.dialogue.ready ||
      ctx.row.revision !== job.revision
    )
      throw new Error("Stale");
    const configRow = (
      await db.pool.query("SELECT * FROM dialogue_configs WHERE run_id=$1", [
        ctx.runId,
      ])
    ).rows[0];
    metadata = {
      ...metadata,
      stage: ctx.row.state.stage,
      rubricVersion: ctx.rubricVersion,
      actorId: account.id,
    };
    if (protectedStage(ctx.row.state.stage)) {
      reply = PROCESS;
      mode = "PROCESS_ONLY";
    } else if (configRow) {
      const cfg = configSchema.parse(configRow.payload);
      metadata = {
        ...metadata,
        configId: configRow.id,
        model: cfg.model,
        digest: cfg.digest,
        scriptVersion: cfg.version,
        rubricVersion: cfg.rubricVersion,
        indexId: cfg.indexId,
      };
      const pinned = (
        await db.pool.query(
          "SELECT i.id,i.fixture FROM run_material_indexes b JOIN material_indexes i ON i.id=b.index_id WHERE b.run_id=$1",
          [ctx.runId],
        )
      ).rows[0];
      if (
        !pinned ||
        pinned.id !== cfg.indexId ||
        pinned.fixture !== cfg.fixture ||
        cfg.fixture !== ctx.fixture
      )
        throw new Error("Binding changed");
      let candidates: ReturnType<typeof eligibleUnits> = [];
      try {
        const retrieved = await withDeadline(
          () =>
            retrieve(db, env, identity, {
              runId: ctx.runId,
              query: job.message,
              concept: ctx.concept,
              stage: ctx.row.state.stage,
            }),
          abort.signal,
        );
        sources = retrieved.hits as Source[];
        candidates = eligibleUnits(
          cfg,
          sources,
          ctx.row.state.stage,
          ctx.qid,
        ).slice(0, 6);
        if (candidates.length) {
          const lastProbe = (
            await db.pool.query(
              "SELECT max(finished_at) AS at FROM dialogue_turns WHERE audit->>'configId'=$1 AND (audit->>'attempts')::int>0",
              [configRow.id],
            )
          ).rows[0].at;
          const fixed =
            lastProbe &&
            Date.now() - new Date(lastProbe).getTime() < 60000 &&
            configRow.unavailable_since &&
            Date.now() - new Date(configRow.unavailable_since).getTime() >
              120000
              ? fixedDialogue(candidates, sources, ctx.row.state.stage, ctx.qid)
              : null;
          if (fixed) {
            reply = fixed.text;
            support = fixed.support;
            mode = "FIXED_VALIDATED";
          } else {
            const result = await formulate(
              {
                config: cfg,
                units: candidates,
                message: job.message,
                stage: ctx.row.state.stage,
              },
              (raw) =>
                validateDialogue(
                  raw,
                  candidates,
                  sources,
                  ctx.row.state.stage,
                  ctx.qid,
                ),
              abort.signal,
              model,
              () => {
                attempts++;
              },
            );
            reply = result.text;
            support = result.support;
            mode = "OLLAMA_VALIDATED";
            await db.pool.query(
              "UPDATE dialogue_configs SET unavailable_since=NULL WHERE id=$1",
              [configRow.id],
            );
          }
        }
      } catch {
        if (abort.signal.aborted) throw new Error("Cancelled");
        const outage = (
          await db.pool.query(
            "UPDATE dialogue_configs SET unavailable_since=coalesce(unavailable_since,$2) WHERE id=$1 RETURNING unavailable_since",
            [configRow.id, new Date(started)],
          )
        ).rows[0];
        failure = "PROVIDER_OR_VALIDATION_FAILED";
        if (
          Date.now() - new Date(outage.unavailable_since).getTime() >
          120000
        ) {
          const fixed = fixedDialogue(
            candidates,
            sources,
            ctx.row.state.stage,
            ctx.qid,
          );
          if (fixed) {
            reply = fixed.text;
            support = fixed.support;
            mode = "FIXED_VALIDATED";
          } else if (cfg.fallbackText) {
            reply = cfg.fallbackText;
            mode = "FIXED_PROCESS";
          } else mode = "UNAVAILABLE";
        } else mode = "UNAVAILABLE";
      }
    }
  } catch {
    failure = abort.signal.aborted
      ? "CANCELLED_OR_STALE"
      : "CONTEXT_UNAVAILABLE";
    mode = "UNAVAILABLE";
    reply = LIMITED;
  } finally {
    clearTimeout(timer);
    clearInterval(poll);
    parent.removeEventListener("abort", stop);
  }

  await transaction(db, async (c) => {
    let ctx;
    try {
      ctx = await learningDialogueContext(c, env, identity, job.session_id);
    } catch {
      /* Access no longer valid. */
    }
    const turn = (
      await c.query("SELECT * FROM dialogue_turns WHERE id=$1 FOR UPDATE", [
        job.id,
      ])
    ).rows[0];
    if (turn.status !== "RUNNING") return;
    const authValid =
      !job.audit.authSessionId ||
      (
        await c.query(
          "SELECT 1 FROM auth_session s JOIN accounts a ON a.auth_user_id=s.user_id WHERE s.id=$1 AND a.id=$2 AND s.expires_at>clock_timestamp() AND a.enabled",
          [job.audit.authSessionId, job.audit.actorId],
        )
      ).rowCount;
    const stale =
      !authValid ||
      abort.signal.aborted ||
      Date.now() >= Date.parse(job.audit.expiresAt) ||
      !ctx?.writable ||
      !ctx?.dialogue.ready ||
      ctx.row.revision !== job.revision ||
      ctx.qid !== job.question_id ||
      Date.now() > new Date(turn.lease_until).getTime();
    const accepted =
      !stale &&
      [
        "OLLAMA_VALIDATED",
        "FIXED_VALIDATED",
        "FIXED_PROCESS",
        "PROCESS_ONLY",
      ].includes(mode);
    if (accepted && ctx) {
      const b = ctx.budget;
      if ((b.clarifications[ctx.qid] ?? 0) >= 2)
        throw new Error("Budget changed");
      b.clarifications[ctx.qid] = (b.clarifications[ctx.qid] ?? 0) + 1;
      ctx.row.state.budgets[ctx.scope] = b;
      const r = (
        await c.query(
          "UPDATE learning_sessions SET state=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING revision",
          [job.session_id, JSON.stringify(ctx.row.state)],
        )
      ).rows[0];
      await c.query(
        "INSERT INTO learning_events(session_id,command_id,command_hash,revision,payload) VALUES($1,$2,$3,$4,$5)",
        [
          job.session_id,
          job.command_id,
          job.command_hash,
          r.revision,
          JSON.stringify({
            action: "dialogue",
            turnId: job.id,
            stage: ctx.row.state.stage,
            clarifications: b.clarifications[ctx.qid],
            transition: false,
          }),
        ],
      );
    }
    await c.query(
      "UPDATE dialogue_turns SET status=$2,reply=$3,mode=$4,finished_at=clock_timestamp(),audit=audit || $5::jsonb WHERE id=$1",
      [
        job.id,
        stale ? "STALE" : "DONE",
        stale ? null : reply,
        mode,
        JSON.stringify({
          ...metadata,
          sources: sources.map(({ text, ...rest }) => {
            void text;
            return rest;
          }),
          support,
          attempts,
          latencyMs: Date.now() - new Date(job.created_at).getTime(),
          processingMs: Date.now() - started,
          queueMs: started - new Date(job.created_at).getTime(),
          failure,
          fixture: job.audit.fixture ?? true,
        }),
      ],
    );
  });
  return true;
}
