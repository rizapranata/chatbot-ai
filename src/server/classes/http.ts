import type { Database } from "../db/connection";
import type { Identity } from "../auth/identity";
import { route } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import {
  addParticipants,
  classActor,
  classDetail,
  classOptions,
  createClass,
  listClasses,
  searchStudents,
} from "./service";
export function classesHttp(
  db: Database,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
  id?: string,
) {
  return route(async (request) => {
    const actor = classActor(
      await identify(request.headers),
      request.method !== "GET",
    );
    const params = new URL(request.url).searchParams;
    if (request.method === "GET") {
      if (id)
        return params.has("q")
          ? searchStudents(db, actor, id, params.get("q"))
          : classDetail(db, actor, id, params.get("page") ?? 1);
      return params.has("options")
        ? classOptions(db, actor)
        : listClasses(db, actor, params.get("page") ?? 1);
    }
    if (request.method !== "POST" || request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    return id
      ? addParticipants(db, actor, id, await readJson(request))
      : createClass(db, actor, await readJson(request));
  });
}
