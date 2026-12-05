import { readJson } from "../http/json";
import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { requireIdentity } from "../auth/identity";
import { route } from "../http/route";
import { AppError } from "../http/errors";
import {
  commandSchema,
  phaseSchema,
} from "../../features/assessment/contracts";
import { accessAttempt, listAssessments, startAttempt } from "./service";

export function assessmentHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
) {
  return route(async (request) => {
    const actor = requireIdentity(await identify(request.headers));
    const id = new URL(request.url).searchParams.get("id");
    if (id && !z.uuid().safeParse(id).success)
      throw new AppError("NOT_FOUND", 404);
    if (request.method === "GET")
      return id
        ? accessAttempt(db, env, actor, id)
        : listAssessments(db, env, actor);
    if (request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    const input = await readJson(request);
    if (request.method === "POST") {
      const parsed = z
        .object({ enrollmentId: z.uuid(), phase: phaseSchema })
        .strict()
        .safeParse(input);
      if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
      return startAttempt(
        db,
        env,
        actor,
        parsed.data.enrollmentId,
        parsed.data.phase,
      );
    }
    const parsed = commandSchema.safeParse(input);
    if (!id || !parsed.success) throw new AppError("INVALID_INPUT", 400);
    return accessAttempt(db, env, actor, id, parsed.data);
  });
}
