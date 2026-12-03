import { AppError } from "../http/errors";

// Stage 2 replaces this with verified server-session and scope policies.
// No identity from a header, cookie, body or fixture is accepted in Stage 1.
export function requireAuthenticatedAccess(): never {
  throw new AppError("AUTHENTICATION_REQUIRED", 401);
}
