import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node", include: ["tests/research-protocol.integration.test.ts"], testTimeout:30000, hookTimeout:60000, fileParallelism:false } });
