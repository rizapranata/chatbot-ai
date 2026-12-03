import "server-only";
import { getEnvironment } from "../../config/env";
import { createDatabase, type Database } from "./connection";

const state = globalThis as typeof globalThis & { flubotDatabase?: Database };
export function getDatabase(): Database {
  return (state.flubotDatabase ??= createDatabase(getEnvironment()));
}
