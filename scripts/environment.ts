import { loadEnvConfig } from "@next/env";
import { getEnvironment, requireDevelopmentDatabase } from "../src/config/env";

export function developmentEnvironment() {
  loadEnvConfig(process.cwd(), true);
  const env = getEnvironment();
  requireDevelopmentDatabase(env);
  return env;
}
