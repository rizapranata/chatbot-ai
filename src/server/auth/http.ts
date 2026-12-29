import { sql } from "drizzle-orm";
import { createAuth } from "./factory";
import type { Environment } from "../../config/env";
import type { AuthEnvironment } from "../../config/auth-env";
import { loginInput, roleHome } from "../../features/auth/contracts";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { AppError } from "../http/errors";
import { responseRoute } from "../http/route";
import type { AuthInstance } from "./factory";
import { resolveIdentity, requireIdentity } from "./identity";
import { consumeLoginAttempt } from "./throttle";

async function readLogin(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("INVALID_INPUT", 400);
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("INVALID_INPUT", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 2048) {
        await reader.cancel();
        throw new AppError("INVALID_INPUT", 400);
      }
      chunks.push(part.value);
    }
    const result = loginInput.safeParse(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    );
    if (!result.success) throw new AppError("INVALID_INPUT", 400);
    return result.data;
  } catch {
    throw new AppError("INVALID_INPUT", 400);
  } finally {
    reader.releaseLock();
  }
}
export function authHttp(
  database: Database,
  auth: AuthInstance,
  env: Environment,
  authEnv: AuthEnvironment,
) {
  return responseRoute(async (request, { requestId }) => {
    const path = new URL(request.url).pathname;
    const sessionPath =
      path === "/api/auth/session" && request.method === "GET";
    const login =
      path === "/api/auth/sign-in/username" && request.method === "POST";
    const logout = path === "/api/auth/sign-out" && request.method === "POST";
    if (!sessionPath && !login && !logout) throw new AppError("FORBIDDEN", 403);
    await verifyDatabase(database, env);
    if (sessionPath) {
      const identity = requireIdentity(
        await resolveIdentity(database, auth, env, request.headers),
      );
      const { sessionId, ...publicIdentity } = identity;
      void sessionId;
      return Response.json({ data: publicIdentity, requestId });
    }
    if (request.headers.get("origin") !== new URL(authEnv.AUTH_BASE_URL).origin)
      throw new AppError("FORBIDDEN", 403);
    if (login) await consumeLoginAttempt(database);
    const input = login ? await readLogin(request) : undefined;
    if (input) await consumeLoginAttempt(database, input.username);
    const headers = new Headers({
      "Content-Type": "application/json",
      Origin: new URL(authEnv.AUTH_BASE_URL).origin,
    });
    if (request.headers.get("cookie"))
      headers.set("cookie", request.headers.get("cookie")!);
    const nativeRequest = () =>
      new Request(`${new URL(authEnv.AUTH_BASE_URL).origin}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(input ? { ...input, rememberMe: true } : {}),
      });
    const native = input
      ? await database.db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${`account-login:${input.username}`},0))`,
          );
          return createAuth(tx, authEnv).handler(nativeRequest());
        })
      : await auth.handler(nativeRequest());
    if (!native.ok)
      throw new AppError(
        native.status >= 500 ? "SERVICE_UNAVAILABLE" : "INVALID_CREDENTIALS",
        native.status >= 500 ? 503 : 401,
      );
    const responseHeaders = new Headers();
    const cookies = native.headers.getSetCookie();
    for (const cookie of cookies) responseHeaders.append("Set-Cookie", cookie);
    if (login) {
      const sessionHeaders = new Headers({
        cookie: cookies.map((c) => c.split(";")[0]).join("; "),
      });
      const identity = await resolveIdentity(
        database,
        auth,
        env,
        sessionHeaders,
      );
      if (!identity) {
        // Revoke sessions issued to an unmapped/disabled/fixture account before returning failure.
        await auth.api.signOut({ headers: sessionHeaders });
        throw new AppError("INVALID_CREDENTIALS", 401);
      }
      return Response.json(
        { data: { redirectTo: roleHome[identity.role] }, requestId },
        { headers: responseHeaders },
      );
    }
    return Response.json(
      { data: { signedOut: true }, requestId },
      { headers: responseHeaders },
    );
  });
}
