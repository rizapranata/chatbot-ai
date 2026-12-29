import type { Database } from "../db/connection";
import type { Identity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import {
  accountAdmin,
  accountDetail,
  listAccounts,
  manageAccount,
  registerAccount,
  registrationOptions,
} from "./accounts";

export function accountsHttp(
  db: Database,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
  id?: string,
) {
  return route(async (request) => {
    const actor = accountAdmin(await identify(request.headers));
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      if (!id && params.has("options")) return registrationOptions(db, actor);
      return id
        ? accountDetail(db, actor, id)
        : listAccounts(db, actor, {
            q: params.get("q") ?? "",
            page: params.get("page") ?? 1,
            ...(params.has("role") ? { role: params.get("role") } : {}),
          });
    }
    if (request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    if (!id && request.method === "POST")
      return registerAccount(db, actor, await readJson(request));
    if (id && request.method === "PATCH")
      return manageAccount(db, actor, id, await readJson(request));
    throw new AppError("FORBIDDEN", 403);
  });
}
