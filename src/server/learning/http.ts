import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { requireIdentity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import { commandSchema } from "../../features/learning/contracts";
import { accessLearning, listLearning, startLearning } from "./service";

export function learningHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (h: Headers) => Promise<Identity | null>,
) {
  return route(async (request) => {
    const actor = requireIdentity(await identify(request.headers));
    const id = new URL(request.url).searchParams.get("id");
    if (id && !z.uuid().safeParse(id).success)
      throw new AppError("NOT_FOUND", 404);
    if (request.method === "GET")
      return id
        ? accessLearning(db, env, actor, id)
        : listLearning(db, env, actor);
    if (request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    const body = await readJson(request);
    if (request.method === "POST") {
      const parsed = z
        .object({ enrollmentId: z.uuid() })
        .strict()
        .safeParse(body);
      if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
      return startLearning(db, env, actor, parsed.data.enrollmentId);
    }
    const parsed = commandSchema.safeParse(body);
    if (!id || !parsed.success) throw new AppError("INVALID_INPUT", 400);
    return accessLearning(db, env, actor, id, parsed.data);
  });
}
