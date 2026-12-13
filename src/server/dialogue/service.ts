import { createHash } from "node:crypto";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { transaction } from "../assessment/service";
import { learningDialogueContext } from "../learning/service";
import { sendSchema, type ChatTurn } from "../../features/dialogue/contracts";
import { evaluateDialogueEvidence } from "./evaluation";
import { PROMPT_VERSION } from "./policy";
export const QUEUE_LIMIT = 8;
export const publicTurn = (r: Record<string, unknown>): ChatTurn => ({
  id: String(r.id),
  commandId: String(r.command_id),
  message: String(r.message),
  status: String(r.status),
  reply: r.reply as string | null,
  mode: r.mode as string | null,
  createdAt: new Date(r.created_at as string).toISOString(),
  assessment: "UNASSESSABLE",
  fixture: (r.audit as { fixture?: boolean } | undefined)?.fixture ?? true,
});

export async function expireTurns(db: Database) {
  await db.pool.query(
    "UPDATE dialogue_turns SET status='EXPIRED',mode='EXPIRED',finished_at=clock_timestamp(),audit=audit || jsonb_build_object('failure','LEASE_OR_QUEUE_EXPIRED','latencyMs',extract(epoch FROM clock_timestamp()-created_at)*1000) WHERE (status='RUNNING' AND lease_until<clock_timestamp()) OR (status='QUEUED' AND created_at<clock_timestamp()-interval '2 minutes')",
  );
}

export async function enqueue(
  db: Database,
  env: Environment,
  identity: Identity | null,
  input: unknown,
) {
  const v = sendSchema.parse(input),
    hash = createHash("sha256").update(JSON.stringify(v)).digest("hex");
  await expireTurns(db);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872108)");
    const ctx = await learningDialogueContext(c, env, identity, v.sessionId);
    const prior = (
      await c.query(
        "SELECT * FROM dialogue_turns WHERE session_id=$1 AND command_id=$2",
        [v.sessionId, v.commandId],
      )
    ).rows[0];
    if (prior) {
      if (prior.command_hash !== hash)
        throw new AppError("REVISION_CONFLICT", 409);
      return publicTurn(prior);
    }
    if (!ctx.writable || !ctx.dialogue.ready)
      throw new AppError("LEARNING_BLOCKED", 409);
    if (v.revision !== ctx.row.revision)
      throw new AppError("REVISION_CONFLICT", 409);
    if ((ctx.budget.clarifications[ctx.qid] ?? 0) >= 2)
      throw new AppError("LEARNING_BLOCKED", 409);
    const load = (
      await c.query(
        "SELECT count(*) FILTER(WHERE status IN ('QUEUED','RUNNING'))::int AS total,count(*) FILTER(WHERE session_id=$1 AND status IN ('QUEUED','RUNNING'))::int AS own,count(*) FILTER(WHERE session_id=$1 AND created_at>clock_timestamp()-interval '1 minute')::int AS recent FROM dialogue_turns",
        [v.sessionId],
      )
    ).rows[0];
    if (load.total >= QUEUE_LIMIT || load.own || load.recent >= 8)
      throw new AppError("RATE_LIMITED", 429);
    const config = (
      await c.query("SELECT payload FROM dialogue_configs WHERE run_id=$1", [
        ctx.runId,
      ])
    ).rows[0]?.payload;
    const r = (
      await c.query(
        "INSERT INTO dialogue_turns(session_id,command_id,command_hash,revision,question_id,message,status,audit) VALUES($1,$2,$3,$4,$5,$6,'QUEUED',$7) RETURNING *",
        [
          v.sessionId,
          v.commandId,
          hash,
          v.revision,
          ctx.qid,
          v.message,
          JSON.stringify({
            fixture: ctx.fixture,
            promptVersion: PROMPT_VERSION,
            model: config?.model ?? null,
            digest: config?.digest ?? null,
            indexId: config?.indexId ?? null,
            scriptVersion: config?.version ?? null,
            sources: [],
            support: [],
            attempts: null,
            actorId: ctx.actor.id,
            expiresAt: ctx.actor.expiresAt,
            authSessionId: ctx.actor.sessionId,
            stage: ctx.row.state.stage,
            evaluation: evaluateDialogueEvidence(),
            rubricVersion: config?.rubricVersion ?? ctx.rubricVersion,
          }),
        ],
      )
    ).rows[0];
    return publicTurn(r);
  });
}

export async function listTurns(
  db: Database,
  env: Environment,
  identity: Identity | null,
  id: string,
) {
  await expireTurns(db);
  return transaction(db, async (c) => {
    await learningDialogueContext(c, env, identity, id);
    return (
      await c.query(
        "SELECT * FROM (SELECT * FROM dialogue_turns WHERE session_id=$1 ORDER BY created_at DESC LIMIT 50) t ORDER BY created_at",
        [id],
      )
    ).rows.map(publicTurn);
  });
}

export async function cancelTurn(
  db: Database,
  env: Environment,
  identity: Identity | null,
  sessionId: string,
  commandId: string,
) {
  return transaction(db, async (c) => {
    await learningDialogueContext(c, env, identity, sessionId);
    const r = (
      await c.query(
        "UPDATE dialogue_turns SET status='CANCELLED',mode='CANCELLED',finished_at=clock_timestamp(),audit=audit || jsonb_build_object('failure','CANCELLED','latencyMs',extract(epoch FROM clock_timestamp()-created_at)*1000) WHERE session_id=$1 AND command_id=$2 AND status IN ('QUEUED','RUNNING') RETURNING id",
        [sessionId, commandId],
      )
    ).rows;
    return { cancelled: r.length > 0 };
  });
}
