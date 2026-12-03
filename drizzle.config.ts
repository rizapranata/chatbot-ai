import { defineConfig } from "drizzle-kit";

// Generation is offline; migration execution uses the guarded CLI.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  strict: true,
});
