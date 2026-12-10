import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { requireIdentity, type Identity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import { commandSchema, concepts } from "../../features/assessment/contracts";
import { schedules } from "./schedule";
import { accessFollowup, posttestOutcome, startFollowup } from "./posttest";

export function posttestHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (h: Headers) => Promise<Identity | null>,
  kind: "schedule" | "outcome" | "followup",
) {
  return route(async (request) => {
    const actor = requireIdentity(await identify(request.headers));
    if (request.method !== "GET" && request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    if (kind === "schedule")
      return schedules(
        db,
        env,
        actor,
        request.method === "GET" ? undefined : await readJson(request),
      );
    const id = new URL(request.url).searchParams.get("id");
    if (request.method === "GET" || request.method === "PATCH") {
      if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", 404);
      if (kind === "outcome") return posttestOutcome(db, env, actor, id!);
      const command =
        request.method === "PATCH"
          ? commandSchema.safeParse(await readJson(request))
          : null;
      if (command && !command.success) throw new AppError("INVALID_INPUT", 400);
      return accessFollowup(db, env, actor, id!, command?.data);
    }
    const input = z
      .object({
        posttestId: z.uuid(),
        concept: z.enum(concepts),
        activityAcknowledged: z.literal(true),
      })
      .strict()
      .safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT", 400);
    return startFollowup(
      db,
      env,
      actor,
      input.data.posttestId,
      input.data.concept,
    );
  });
}
