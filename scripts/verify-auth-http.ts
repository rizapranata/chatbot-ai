import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { fixtureIds as ids } from "../fixtures/development/foundation";

async function main() {
  const env = parseEnvironment(process.env); requireDevelopmentDatabase(env);
  if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test")) throw new Error("Fresh test database required.");
  const database = createDatabase(env);
  const base = "http://127.0.0.1:3110";
  const password = randomBytes(20).toString("base64url");
  const childEnv = { ...process.env, FLUBOT_VERIFY: "1", AUTH_BASE_URL: base, AUTH_SECRET: randomBytes(48).toString("base64url") };
  let server: ReturnType<typeof spawn> | undefined;
  const run = (script: string, input?: unknown) => execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`], {
    env: childEnv, input: input ? JSON.stringify(input) : undefined, stdio: ["pipe", "pipe", "pipe"], timeout: 30000,
  });
  const cookie = (r: Response) => r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const login = (username: string) => fetch(base + "/api/auth/sign-in/username", {
    method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
  });
  try {
    assert.equal((await database.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount, 0, "Refusing nonempty database");
    run("migrate"); run("fixtures");
    for (const [username, role] of [["fixture-student","STUDENT"],["fixture-teacher","TEACHER"],["fixture-researcher","RESEARCHER"]]) {
      run("provision", {username,role,password});
    }
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3110"], {
      env: childEnv, stdio: ["ignore", "pipe", "pipe"],
    });
    // Consume output without persisting request bodies, cookies or environment values.
    server.stdout?.resume(); server.stderr?.resume();
    let ready = false;
    for (let i=0;i<80;i++) {
      if (server.exitCode !== null) throw new Error("Verification server exited before readiness.");
      try { ready = (await fetch(base+"/api/health", {signal:AbortSignal.timeout(1000)})).status===200; } catch {}
      if (ready) break;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready,"Server readiness timed out");
    const page = await fetch(base+"/login"); assert.equal(page.status,200);
    assert.match(await page.text(),/Kode peserta atau nama pengguna/);
    assert.equal((await fetch(base+`/api/classes/${ids.classroom}`)).status,401);
    assert.equal((await fetch(base+"/api/dashboard")).status,401);
    for (const [username,home] of [["fixture-student","/siswa"],["fixture-teacher","/guru"],["fixture-researcher","/peneliti"]]) {
      const r=await login(username);assert.equal(r.status,200);assert.equal((await r.json()).data.redirectTo,home);
      const sessionCookie=cookie(r);
      const room=await fetch(base+home,{headers:{Cookie:sessionCookie}});assert.equal(room.status,200);assert.match(await room.text(),new RegExp(username));
      const dash=await fetch(base+"/api/dashboard?role=RESEARCHER&classId=spoofed",{headers:{Cookie:sessionCookie,"X-Role":"RESEARCHER"}});
      assert.equal(dash.status,200);
      const dashboard=await dash.json();
      if(username==="fixture-student") {
        assert.equal(dashboard.data.role,"STUDENT");
        assert.equal(dashboard.data.memberships.length,1);
        assert.doesNotMatch(JSON.stringify(dashboard),/"(?:category|answer|key|group|classrooms|runs)"|MSC|\bSC\b|\bLK\b/);
      }
      const scoped=await fetch(base+`/api/classes/${ids.classroom}`,{headers:{Cookie:sessionCookie}});assert.equal(scoped.status,200);
      const payload=await (await fetch(base+"/api/auth/session",{headers:{Cookie:sessionCookie}})).text();
      assert.doesNotMatch(payload,/accounts\.flubot|token|password|email/);
      if(username==="fixture-student") {
        assert.equal((await fetch(base+`/api/accounts/${ids.researcher}`,{headers:{Cookie:sessionCookie,"X-Role":"RESEARCHER"}})).status,404);
        const wrongRoom=await fetch(base+"/guru",{headers:{Cookie:sessionCookie}});
        // Next can send a streamed redirect with HTTP 200; only the student's room may appear.
        const wrongHtml = await wrongRoom.text();
        assert.doesNotMatch(wrongHtml,/Kenali perjalanan kelas Anda/);
        assert.ok(wrongRoom.url.endsWith("/siswa") || /url=\/siswa/.test(wrongHtml), "Server must redirect a student away from the teacher dashboard");
      }
      const logout=await fetch(base+"/api/auth/sign-out",{method:"POST",headers:{Cookie:sessionCookie,Origin:base}});assert.equal(logout.status,200);
      assert.equal((await fetch(base+"/api/auth/session",{headers:{Cookie:sessionCookie}})).status,401);
    }
    const sessionCookie=cookie(await login("fixture-student"));
    await database.pool.query("UPDATE auth_session SET expires_at=clock_timestamp()-interval '1 second'");
    assert.equal((await fetch(base+`/api/classes/${ids.classroom}`,{headers:{Cookie:sessionCookie}})).status,401);
    for (const path of ["sign-up/email","register","admin/create-user"]) {
      assert.equal((await fetch(base+"/api/auth/"+path,{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({role:"RESEARCHER"})})).status,403);
    }
    console.log("PASS: CLI provisioning; rendered login/three role pages; direct API/session/cookies; role spoof and sign-up rejection; logout and expiry over production HTTP.");
  } finally {
    if (server && server.exitCode === null) { server.kill("SIGTERM"); await once(server,"exit"); }
    await database.pool.end();
  }
}
main().catch(() => { console.error("Auth HTTP verification failed. Use a fresh test database, build with FLUBOT_VERIFY=1, and ensure port 3110 is free."); process.exitCode=1; });
