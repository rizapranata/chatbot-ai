import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import { getAuthEnvironment } from "./src/config/auth-env";
import { getEnvironment } from "./src/config/env";

const nextConfig: NextConfig = {
  // Separate generated files when verifying alongside an existing dev server.
  distDir: process.env.FLUBOT_VERIFY === "1" ? ".next-verification" : ".next",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) {
    getEnvironment();
    getAuthEnvironment();
  }
  return nextConfig;
}
