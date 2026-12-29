import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins";
import type { AuthEnvironment } from "../../config/auth-env";
import type { Database } from "../db/connection";
import {
  authCredential,
  authSession,
  authUser,
  authVerification,
} from "../db/auth-schema";

type Transaction = Parameters<Parameters<Database["db"]["transaction"]>[0]>[0];
export function createAuth(
  db: Database["db"] | Transaction,
  env: AuthEnvironment,
  provisioning = false,
) {
  return betterAuth({
    appName: "FluBot",
    baseURL: env.AUTH_BASE_URL,
    basePath: "/api/auth",
    secret: env.AUTH_SECRET,
    trustedOrigins: [new URL(env.AUTH_BASE_URL).origin],
    database: drizzleAdapter(db, {
      provider: "pg",
      transaction: true,
      schema: {
        user: authUser,
        session: authSession,
        account: authCredential,
        verification: authVerification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !provisioning,
      autoSignIn: false,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 3600,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: new URL(env.AUTH_BASE_URL).protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: [] },
    },
    // Atomic PostgreSQL throttling is applied before every public login, including malformed input.
    // No proxy-supplied identity/IP is trusted and server-side auth.api cannot bypass the HTTP wrapper.
    rateLimit: { enabled: false },
    logger: { disabled: true },
    telemetry: { enabled: false },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 64,
        usernameValidator: (value) => /^[a-z0-9][a-z0-9._-]{2,63}$/.test(value),
        usernameNormalization: (value) => value.trim().toLowerCase(),
        immutableUsername: true,
      }),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Even a mistakenly mounted native handler must never expose sign-up/update/email endpoints.
        if (
          ctx.request &&
          !["/sign-in/username", "/sign-out"].includes(ctx.path)
        ) {
          throw new APIError("FORBIDDEN", { message: "Endpoint disabled." });
        }
      }),
    },
  });
}
export type AuthInstance = ReturnType<typeof createAuth>;
