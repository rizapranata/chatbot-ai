import { connection } from "next/server";
import { getDatabase } from "@/server/db";
import { currentIdentity } from "@/server/auth/current";
import { route } from "@/server/http/route";
import { readScopedClass } from "@/server/services/access";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  return route(async () =>
    readScopedClass(
      getDatabase(),
      await currentIdentity(request.headers),
      (await context.params).id,
    ),
  )(request);
}
