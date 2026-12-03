import "server-only";
import { headers } from "next/headers";
import { getEnvironment } from "../../config/env";
import { getDatabase } from "../db";
import { getAuth } from "./runtime";
import { resolveIdentity } from "./identity";

export async function currentIdentity(input?: Headers) {
  // Read runtime headers before initializing services; prerender must not read secrets or connect to DB.
  const requestHeaders = input ?? await headers();
  return resolveIdentity(getDatabase(), getAuth(), getEnvironment(), requestHeaders);
}
