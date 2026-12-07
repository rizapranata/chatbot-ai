import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { requireIdentity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import { searchSchema } from "./contracts";
import { searchMaterials } from "./retrieval";

export function materialHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
) {
  return route(async (request) => {
    const actor = requireIdentity(await identify(request.headers));
    if (request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    const parsed = searchSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
    return searchMaterials(db, env, actor, parsed.data);
  });
}
