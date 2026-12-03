import { connection } from "next/server";
import { route } from "@/server/http/route";
import { requireAuthenticatedAccess } from "@/server/policies/access";

const reject = route(async () => requireAuthenticatedAccess());
// Fail closed for all unimplemented business/auth/seed paths.
async function denied(request: Request) {
  await connection();
  return reject(request);
}
export {
  denied as GET,
  denied as POST,
  denied as PUT,
  denied as PATCH,
  denied as DELETE,
  denied as OPTIONS,
  denied as HEAD,
};
