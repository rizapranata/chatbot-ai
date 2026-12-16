import type { PoolClient } from "pg";
import { instrumentReady, pairReady, learningReady, learningWindowReady, orderedWindows, type AssessmentConfig, type Window } from "./policy";
import { AppError } from "../http/errors";

export async function configurationState(c: PoolClient, runId: string) {
  const run = (await c.query("SELECT id,code,status,is_fixture,protocol_version FROM research_runs WHERE id=$1", [runId])).rows[0];
  const assessments = (await c.query<AssessmentConfig>("SELECT cfg.*,i.payload FROM assessment_configs cfg JOIN instrument_versions i ON i.id=cfg.instrument_id WHERE cfg.run_id=$1", [runId])).rows;
  const pre = assessments.find(a => a.phase === "PRE"), post = assessments.find(a => a.phase === "POST");
  const learning = (await c.query<Window & { id: string; fixture: boolean; payload: unknown }>("SELECT * FROM learning_configs WHERE run_id=$1", [runId])).rows[0];
  const runReady = !!run && !run.is_fixture && run.status === "DRAFT";
  const pair = pairReady(pre, post);
  const assessmentOrder = orderedWindows(pre, post);
  return { run, pre, post, learning, runReady, pair,
    assessmentReady: runReady && pair && assessmentOrder,
    learningReady: runReady && pair && !!learning && !learning.fixture && learningReady(learning.payload, pre?.payload) &&
      learningWindowReady(learning) && orderedWindows(pre, post, learning),
    ordered: orderedWindows(pre, post, learning),
    preReady: instrumentReady(pre), postReady: instrumentReady(post),
  };
}
export async function assertConfiguration(c: PoolClient, runId: string, capability: "assessment" | "learning") {
  const state = await configurationState(c, runId);
  if (state.run?.is_fixture) return;
  if (!(capability === "assessment" ? state.assessmentReady : state.learningReady))
    throw new AppError(capability === "assessment" ? "ASSESSMENT_BLOCKED" : "LEARNING_BLOCKED", 409);
}
