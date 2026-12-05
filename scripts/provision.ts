import { getAuthEnvironment } from "../src/config/auth-env";
import { createDatabase } from "../src/server/db/connection";
import { provisionAccount } from "../src/server/auth/provision";
import { developmentEnvironment } from "./environment";

async function main() {
  if (process.argv.length > 2 || process.stdin.isTTY) {
    console.error(
      "Provisioning reads JSON from stdin, not a filename argument. Use: pnpm auth:provision < /path/to/account.json",
    );
    process.exitCode = 1;
    return;
  }
  const env = developmentEnvironment();
  const authEnv = getAuthEnvironment();
  // Read through stdin so passwords need not be command-line arguments or shell history.
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 8192) throw new Error("Input too large.");
    chunks.push(Buffer.from(chunk));
  }
  const input: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const database = createDatabase(env);
  try {
    const account = await provisionAccount(database, env, authEnv, input);
    console.log(
      JSON.stringify({ event: "development_account_provisioned", ...account }),
    );
  } finally {
    await database.pool.end();
  }
}

main().catch(() => {
  console.error(
    "Provisioning refused or failed. Check DEVELOPMENT configuration, unique username, role, class/group and password length. Input and credentials are not logged.",
  );
  process.exitCode = 1;
});
