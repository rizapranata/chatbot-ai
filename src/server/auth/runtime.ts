import "server-only";
import { getAuthEnvironment } from "../../config/auth-env";
import { getDatabase } from "../db";
import { createAuth } from "./factory";

export function getAuth() {
  return createAuth(getDatabase().db, getAuthEnvironment());
}
