import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getEnvironment } from "../../config/env";
import { getDatabase } from "../db";
import { getAuth } from "./runtime";
import { resolveIdentity } from "./identity";

export async function currentIdentity(input?: Headers) {
  // Auth initialization uses randomness and must not run during speculative prerender.
  // Wait for a real request even when headers are already supplied by a caller.
  await connection();
  // Read runtime headers before initializing services; prerender must not read secrets or connect to DB.
  const requestHeaders = input ?? (await headers());
  return resolveIdentity(
    getDatabase(),
    getAuth(),
    getEnvironment(),
    requestHeaders,
  );
}
