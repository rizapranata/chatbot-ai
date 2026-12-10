import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { requireIdentity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import { sendSchema } from "../../features/dialogue/contracts";
import { enqueue, listTurns, cancelTurn } from "./service";

export function dialogueHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (h: Headers) => Promise<Identity | null>,
) {
  return route(async (request) => {
    const actor = requireIdentity(await identify(request.headers));
    if (request.method === "GET") {
      const id = new URL(request.url).searchParams.get("sessionId");
      if (!z.uuid().safeParse(id).success)
        throw new AppError("INVALID_INPUT", 400);
      return listTurns(db, env, actor, id!);
    }
    if (request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    const raw = await readJson(request);
    if (request.method === "POST") {
      const p = sendSchema.safeParse(raw);
      if (!p.success) throw new AppError("INVALID_INPUT", 400);
      return enqueue(db, env, actor, p.data);
    }
    const p = z
      .object({ sessionId: z.uuid(), commandId: z.uuid() })
      .strict()
      .safeParse(raw);
    if (!p.success) throw new AppError("INVALID_INPUT", 400);
    return cancelTurn(db, env, actor, p.data.sessionId, p.data.commandId);
  });
}
