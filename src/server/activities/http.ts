import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import {
  currentResearchSchedule,
  activityCatalog,
  createActivity,
  listActivities,
  requireResearcher,
} from "./service";
export function activitiesHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
) {
  return route(async (request) => {
    const actor = requireResearcher(await identify(request.headers));
    const params = new URL(request.url).searchParams;
    if (request.method === "GET")
      return params.has("workspace")
        ? currentResearchSchedule(db, env, actor, params.get("runId"))
        : params.has("catalog")
          ? activityCatalog(db, env, actor)
          : listActivities(db, env, actor, params.get("page") ?? 1);
    if (request.method !== "POST" || request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    return createActivity(db, env, actor, await readJson(request));
  });
}
