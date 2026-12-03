import { z } from "zod";
import { EnvironmentError } from "./env";

const schema = z.object({
  AUTH_SECRET: z.string().min(32),
  AUTH_BASE_URL: z.string().url().refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash &&
      url.pathname === "/" && (url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)));
  }),
});
export type AuthEnvironment = z.infer<typeof schema>;
export function getAuthEnvironment(input: Record<string, unknown> = process.env): AuthEnvironment {
  const result = schema.safeParse(input);
  if (!result.success) throw new EnvironmentError(result.error.issues.map(i => String(i.path[0])));
  if (input.APP_MODE === "RESEARCH" && !result.data.AUTH_BASE_URL.startsWith("https://")) {
    throw new EnvironmentError(["AUTH_BASE_URL"]);
  }
  return result.data;
}
