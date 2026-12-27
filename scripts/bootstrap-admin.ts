import { loadEnvConfig } from "@next/env";
import { createInterface } from "node:readline/promises";
import { getEnvironment } from "../src/config/env";
import { getAuthEnvironment } from "../src/config/auth-env";
import { createDatabase } from "../src/server/db/connection";
import { bootstrapAdmin } from "../src/server/auth/bootstrap-admin";

// No password arguments, environment variable, file, echo, or success payload.
function secret(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error); else resolve(value);
      value = "";
    };
    const onData = (buffer: Buffer) => {
      for (const char of buffer.toString("utf8")) {
        if (char === "\u0003" || char === "\u0004") return finish(new Error("Cancelled."));
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char < " " || value.length >= 128) return finish(new Error("Invalid input."));
        else value += char;
      }
    };
    // Disable echo and attach the listener before showing a prompt: a fast
    // typist or paste must not race terminal setup and reveal the password.
    process.stdin.setRawMode(true);
    process.stdin.on("data", onData);
    process.stdin.resume();
    process.stdout.write(prompt);
  });
}

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.argv.length !== 2)
    throw new Error("Use an interactive terminal without arguments.");
  loadEnvConfig(process.cwd(), true);
  const env = getEnvironment(), authEnv = getAuthEnvironment();
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let name: string, username: string;
  try {
    const confirmation = await terminal.question(`Mode ${env.APP_MODE}. Ketik nama database tujuan yang telah Anda verifikasi: `);
    if (confirmation !== decodeURIComponent(new URL(env.DATABASE_URL).pathname.slice(1)))
      throw new Error("Target not confirmed.");
    name = await terminal.question("Nama Admin: ");
    username = await terminal.question("Username Admin: ");
  } finally { terminal.close(); }
  let password = await secret("Password (tidak ditampilkan): ");
  let confirmation = await secret("Ulangi password: ");
  if (password !== confirmation) throw new Error("Password confirmation failed.");
  const database = createDatabase(env);
  try {
    await bootstrapAdmin(database, env, authEnv, { name, username, password });
    console.log("Admin pertama dibuat. Silakan login melalui aplikasi.");
  } finally {
    password = "";
    confirmation = "";
    await database.pool.end();
  }
}
main().catch(() => {
  // Library/validation errors may contain sensitive input. Never print them.
  console.error("Bootstrap gagal atau dibatalkan. Periksa target, migrasi, input, dan apakah Admin sudah dibuat.");
  process.exitCode = 1;
});
