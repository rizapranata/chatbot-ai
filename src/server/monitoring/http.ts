import type { Database } from "../db/connection";
import type { Identity } from "../auth/identity";
import { responseRoute } from "../http/route";
import { readJson } from "../http/json";
import { AppError } from "../http/errors";
import { addNote, identities, participantRoster, readMonitoring, staff } from "./service";
import { exportCsv } from "./export";

export function monitoringHttp(
  db: Database,
  origin: string,
  identify: (headers: Headers) => Promise<Identity | null>,
) {
  return responseRoute(async (request) => {
    const actor = staff(await identify(request.headers)),
      url = new URL(request.url);
    const classId = url.searchParams.get("classId") ?? "",
      kind = url.searchParams.get("kind") ?? "view";
    if (request.method !== "GET" && request.headers.get("origin") !== origin)
      throw new AppError("FORBIDDEN", 403);
    if (kind === "roster") {
      if (request.method !== "GET") throw new AppError("INVALID_INPUT", 400);
      return Response.json({ data: await participantRoster(db, actor, classId) }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (kind === "identities") {
      if (!["GET", "PUT"].includes(request.method))
        throw new AppError("INVALID_INPUT", 400);
      return Response.json({
        data: await identities(
          db,
          actor,
          classId,
          request.method === "PUT" ? await readJson(request) : undefined,
        ),
      });
    }
    if (request.method === "POST" && kind === "note")
      return Response.json({
        data: await addNote(db, actor, await readJson(request)),
      });
    if (
      request.method !== "GET" ||
      !["view", "tests", "summary", "audit"].includes(kind)
    )
      throw new AppError("INVALID_INPUT", 400);
    const data = await readMonitoring(db, actor, classId);
    if (kind === "view") return Response.json({ data });
    const csv = kind === "tests" || kind === "summary";
    return new Response(
      csv ? exportCsv(data, kind) : JSON.stringify(data, null, 2),
      {
        headers: {
          "Content-Type": csv
            ? "text/csv; charset=utf-8"
            : "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="flubot-${kind}-${classId}.${csv ? "csv" : "json"}"`,
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  });
}
