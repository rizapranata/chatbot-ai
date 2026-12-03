import { z } from "zod";

const schema = z.object({
  APP_MODE: z.enum(["DEVELOPMENT", "RESEARCH"]),
  DATABASE_URL: z
    .string()
    .min(1)
    .refine((value) => {
      try {
        const url = new URL(value);
        return (
          ["postgres:", "postgresql:"].includes(url.protocol) &&
          Boolean(url.hostname) &&
          url.pathname.length > 1 &&
          !url.hash
        );
      } catch {
        return false;
      }
    }),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
  DB_CONNECT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(10000)
    .default(2000),
});

export type Environment = z.infer<typeof schema>;
export class EnvironmentError extends Error {
  constructor(public readonly fields: string[]) {
    super(`Invalid environment fields: ${fields.join(", ")}`);
    this.name = "EnvironmentError";
  }
}

// Never include submitted values (in particular DATABASE_URL) in an error.
export function parseEnvironment(input: Record<string, unknown>): Environment {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new EnvironmentError([
      ...new Set(result.error.issues.map((i) => String(i.path[0]))),
    ]);
  }
  return result.data;
}
export function getEnvironment(): Environment {
  return parseEnvironment(process.env);
}

export function requireDevelopmentDatabase(env: Environment): void {
  const url = new URL(env.DATABASE_URL);
  if (
    env.APP_MODE !== "DEVELOPMENT" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/^\/flubot_(development|test)(_[a-z0-9_]+)?$/.test(url.pathname)
  ) {
    throw new Error(
      "Development command requires a local flubot_development or flubot_test database.",
    );
  }
}
