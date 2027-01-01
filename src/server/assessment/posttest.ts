import type { PoolClient } from "pg";
import type { Environment } from "../../config/env";
import type { Database } from "../db/connection";
import type { Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import {
  complete,
  concepts,
  conceptNames,
  type Command,
  type Concept,
} from "../../features/assessment/contracts";
import { aggregate, type Results } from "./scoring";
import {
  accessAttempt,
  applyAttemptCommand,
  expire,
  finish,
  mode,
  now,
  shuffled,
  student,
  transaction,
  view,
  type Row,
} from "./service";
import { sourcesAvailable, type PosttestContent } from "./posttest-content";
import { approvedProtocol } from "../research/protocol";

async function ownedPost(c: PoolClient, id: string, actor: Identity) {
  const row = (
    await c.query(
      `SELECT a.*,i.payload,e.research_run_id FROM assessment_attempts a JOIN enrollments e ON e.id=a.enrollment_id JOIN instrument_versions i ON i.id=a.instrument_id WHERE a.id=$1 AND e.account_id=$2 AND a.phase='POST' FOR UPDATE OF a`,
      [id, actor.id],
    )
  ).rows[0];
  if (!row) throw new AppError("NOT_FOUND", 404);
  if (row.status === "OPEN") throw new AppError("ASSESSMENT_BLOCKED", 409);
  return row as Row & { research_run_id: string };
}

async function content(c: PoolClient, row: Row & { research_run_id: string }) {
  const p = (
    await c.query(
      "SELECT id,payload FROM posttest_packages WHERE run_id=$1 AND instrument_id=$2",
      [row.research_run_id, row.instrument_id],
    )
  ).rows[0] as { id: string; payload: PosttestContent } | undefined;
  return p && (await sourcesAvailable(c, p.payload)) ? p : null;
}

export async function posttestOutcome(
  db: Database,
  env: Environment,
  identity: Identity | null,
  id: string,
) {
  const actor = student(identity);
  await accessAttempt(db, env, actor, id);
  return transaction(db, async (c) => {
    await mode(c, env);
    const row = await ownedPost(c, id, actor),
      p = await content(c, row);
    const pre = (await c.query<{ results: Results }>(
      "SELECT results FROM assessment_attempts WHERE enrollment_id=$1 AND phase='PRE' AND status<>'OPEN'",
      [row.enrollment_id],
    )).rows[0]?.results;
    const restrictedDiscussion = approvedProtocol(row.protocol_version);
    const attempts = (
      await c.query(
        "SELECT id,concept,status,results FROM followup_attempts WHERE posttest_id=$1",
        [id],
      )
    ).rows;
    return {
      posttestId: id,
      treatmentComplete: row.treatment_snapshot?.treatment_complete ?? null,
      summary: {
        total: row.results!.items.length,
        complete: row.results!.items.filter((i) =>
          complete(row.responses[i.id]),
        ).length,
        correctThreeTier: row.results!.items.filter((i) => i.category === "SC")
          .length,
      },
      discussionStatus: restrictedDiscussion ? "RESTRICTED" : p?.payload.discussions.length
        ? "AVAILABLE"
        : "WAITING_CONTENT",
      discussions:
        (!restrictedDiscussion ? p?.payload.discussions : [])?.map((d) => {
          const i = row.payload.items.find((i) => i.id === d.itemId)!;
          return {
            prompt: i.prompt,
            answer: i.answers.find((o) => o.id === i.key.answer)!.text,
            reason: i.reasons.find((o) => o.id === i.key.reason)!.text,
            explanation: d.explanation.text,
          };
        }) ?? [],
      concepts: concepts.map((concept) => {
        const category = row.results!.concepts.find(
          (v) => v.concept === concept,
        )?.category;
        const alt = p?.payload.alternatives.find((a) => a.concept === concept),
          reinforcement = p?.payload.reinforcement.find(
            (r) => r.concept === concept,
          ),
          attempt = attempts.find((a) => a.concept === concept);
        const result = attempt?.results as Results | undefined;
        const next = result
          ? aggregate(result.items.map((i) => i.category)) === "SC"
            ? "Evaluasi tindak lanjut selesai. Hasil utama tetap tersimpan."
            : "Diskusikan kebutuhan bantuan lanjutan dengan guru."
          : null;
        return {
          concept,
          title: conceptNames[concept],
          preCategory: pre?.concepts.find(v => v.concept === concept)?.category ?? null,
          postCategory: category ?? null,
          activity:
            category === "MSC"
              ? "Tindak lanjut alternatif"
              : category === "LK"
                ? "Penguatan"
                : "Refleksi hasil",
          status: attempt
            ? attempt.status
            : category === "MSC"
              ? alt
                ? "READY"
                : "WAITING_CONTENT"
              : category === "LK"
                ? reinforcement
                  ? "AVAILABLE"
                  : "WAITING_CONTENT"
                : "COMPLETE",
          attemptId: attempt?.id ?? null,
          message: next,
          phenomenon:
            category === "MSC" ? (alt?.phenomenon.text ?? null) : null,
          activityText:
            category === "MSC"
              ? (alt?.activity.text ?? null)
              : category === "LK"
                ? (reinforcement?.content.text ?? null)
                : null,
        };
      }),
    };
  });
}
function followupRow(row: Record<string, unknown>, p: PosttestContent): Row {
  const alt = p.alternatives.find((a) => a.concept === row.concept)!;
  return {
    ...row,
    phase: "POST",
    scoring_version: "v2",
    payload: {
      fixture: p.fixture,
      status: p.fixture ? "DRAFT" : "VALIDATED",
      items: alt.items,
    },
  } as Row;
}
export async function startFollowup(
  db: Database,
  env: Environment,
  identity: Identity | null,
  posttestId: string,
  concept: Concept,
) {
  const actor = student(identity);
  return transaction(db, async (c) => {
    await mode(c, env);
    const post = await ownedPost(c, posttestId, actor);
    const old = (
      await c.query(
        "SELECT f.*,p.payload AS package FROM followup_attempts f JOIN posttest_packages p ON p.id=f.package_id WHERE f.posttest_id=$1 AND f.concept=$2 FOR UPDATE OF f",
        [posttestId, concept],
      )
    ).rows[0];
    const time = await now(c);
    if (old) {
      const existing = await expire(
        c,
        followupRow(old, old.package),
        time,
        "followup_attempts",
      );
      if (
        existing.status === "OPEN" &&
        !(await sourcesAvailable(c, old.package))
      )
        throw new AppError("ASSESSMENT_BLOCKED", 409);
      return view(existing, time);
    }
    const p = await content(c, post),
      alt = p?.payload.alternatives.find((a) => a.concept === concept);
    if (
      post.results?.concepts.find((i) => i.concept === concept)?.category !==
        "MSC" ||
      !p ||
      !alt
    )
      throw new AppError("ASSESSMENT_BLOCKED", 409);
    const inserted = (
      await c.query(
        "INSERT INTO followup_attempts(posttest_id,package_id,concept,item_order,started_at,deadline) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
        [
          posttestId,
          p.id,
          concept,
          JSON.stringify(shuffled(alt.items.map((i) => i.id))),
          time,
          new Date(time.getTime() + alt.durationSeconds * 1000),
        ],
      )
    ).rows[0];
    return view(followupRow(inserted, p.payload), time);
  });
}
export async function accessFollowup(
  db: Database,
  env: Environment,
  identity: Identity | null,
  id: string,
  command?: Command,
) {
  const actor = student(identity);
  return transaction(db, async (c) => {
    await mode(c, env);
    const row = (
      await c.query(
        `SELECT f.*,p.payload AS package FROM followup_attempts f JOIN posttest_packages p ON p.id=f.package_id JOIN assessment_attempts a ON a.id=f.posttest_id JOIN enrollments e ON e.id=a.enrollment_id WHERE f.id=$1 AND e.account_id=$2 FOR UPDATE OF f`,
        [id, actor.id],
      )
    ).rows[0];
    if (!row) throw new AppError("NOT_FOUND", 404);
    const time = await now(c),
      r = await expire(
        c,
        followupRow(row, row.package),
        time,
        "followup_attempts",
      );
    if (r.status === "OPEN" && !(await sourcesAvailable(c, row.package)))
      throw new AppError("ASSESSMENT_BLOCKED", 409);
    return applyAttemptCommand(c, r, time, command, "followup_attempts");
  });
}
export async function closeDueFollowups(db: Database, env: Environment) {
  return transaction(db, async (c) => {
    await mode(c, env);
    const rows = await c.query(
      `SELECT f.*,p.payload AS package FROM followup_attempts f JOIN posttest_packages p ON p.id=f.package_id WHERE f.status='OPEN' AND f.deadline<=clock_timestamp() ORDER BY f.deadline LIMIT 100 FOR UPDATE OF f SKIP LOCKED`,
    );
    for (const row of rows.rows)
      await finish(
        c,
        followupRow(row, row.package),
        "TIMED_OUT",
        row.deadline,
        "followup_attempts",
      );
    return rows.rowCount ?? 0;
  });
}
