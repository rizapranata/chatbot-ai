import { assessmentFixture } from "../fixtures/development/assessment";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  parseEnvironment,
  requireDevelopmentDatabase,
} from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { fixtureIds as ids } from "../fixtures/development/foundation";

async function main() {
  const env = parseEnvironment(process.env);
  requireDevelopmentDatabase(env);
  if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test"))
    throw new Error("Fresh test database required.");
  const database = createDatabase(env);
  const base = "http://127.0.0.1:3110";
  const password = randomBytes(20).toString("base64url");
  const childEnv = {
    ...process.env,
    FLUBOT_VERIFY: "1",
    AUTH_BASE_URL: base,
    AUTH_SECRET: randomBytes(48).toString("base64url"),
  };

  let server: ReturnType<typeof spawn> | undefined;
  const run = (script: string, input?: unknown, args: string[] = []) =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", `scripts/${script}.ts`, ...args],
      {
        env: childEnv,
        input: input ? JSON.stringify(input) : undefined,
        stdio: ["pipe", "pipe", "pipe"],
        timeout: 30000,
      },
    );

  const cookie = (r: Response) =>
    r.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

  const login = (username: string) =>
    fetch(base + "/api/auth/sign-in/username", {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  try {
    assert.equal(
      (
        await database.pool.query(
          "SELECT tablename FROM pg_tables WHERE schemaname='public'",
        )
      ).rowCount,
      0,
      "Refusing nonempty database",
    );
    run("migrate");
    run("fixtures");
    for (const [username, role] of [
      ["fixture-student", "STUDENT"],
      ["fixture-teacher", "TEACHER"],
      ["fixture-researcher", "RESEARCHER"],
    ]) {
      run("provision", { username, role, password });
    }

    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3110",
      ],
      {
        env: childEnv,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    // Consume output without persisting request bodies, cookies or environment values.
    server.stdout?.resume();
    server.stderr?.resume();
    let ready = false;
    for (let i = 0; i < 80; i++) {
      if (server.exitCode !== null)
        throw new Error("Verification server exited before readiness.");
      try {
        ready =
          (
            await fetch(base + "/api/health", {
              signal: AbortSignal.timeout(1000),
            })
          ).status === 200;
      } catch {}
      if (ready) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, "Server readiness timed out");
    const page = await fetch(base + "/login");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Kode peserta atau nama pengguna/);
    assert.equal(
      (await fetch(base + `/api/classes/${ids.classroom}`)).status,
      401,
    );
    assert.equal((await fetch(base + "/api/dashboard")).status, 401);
    assert.equal((await fetch(base + "/api/materials/search", {method:"POST"})).status, 401);
    for (const [username, home] of [
      ["fixture-student", "/siswa"],
      ["fixture-teacher", "/guru"],
      ["fixture-researcher", "/peneliti"],
    ]) {
      const r = await login(username);
      assert.equal(r.status, 200);
      assert.equal((await r.json()).data.redirectTo, home);
      const sessionCookie = cookie(r);
      const materials = await fetch(base + "/api/materials/search", {
        method: "POST", headers: {Cookie:sessionCookie, Origin:base, "Content-Type":"application/json"},
        body: JSON.stringify({runId:ids.run, query:"synthetic fixture", concept:"HYDROSTATIC", stage:"ANALYSIS"}),
      });
      assert.equal(materials.status, username === "fixture-student" ? 403 : 200);
      if (materials.ok) assert.equal((await materials.json()).data.status, "NO_CORPUS");
      const room = await fetch(base + home, {
        headers: { Cookie: sessionCookie },
      });
      assert.equal(room.status, 200);
      const roomHtml = await room.text();
      assert.match(roomHtml, new RegExp(username));
      assert.equal((roomHtml.match(/<aside class="dash-sidebar"/g) ?? []).length, 1);
      assert.equal((roomHtml.match(/<header class="dash-topbar"/g) ?? []).length, 1);
      assert.equal((roomHtml.match(/<main[ >]/g) ?? []).length, 1);
      const dash = await fetch(
        base + "/api/dashboard?role=RESEARCHER&classId=spoofed",
        { headers: { Cookie: sessionCookie, "X-Role": "RESEARCHER" } },
      );
      assert.equal(dash.status, 200);
      const dashboard = await dash.json();
      if (username === "fixture-student") {
        assert.equal(dashboard.data.role, "STUDENT");
        assert.equal(dashboard.data.memberships.length, 1);
        assert.doesNotMatch(
          JSON.stringify(dashboard),
          /"(?:category|answer|key|group|classrooms|runs)"|MSC|\bSC\b|\bLK\b/,
        );
      }
      const scoped = await fetch(base + `/api/classes/${ids.classroom}`, {
        headers: { Cookie: sessionCookie },
      });
      assert.equal(scoped.status, 200);
      const payload = await (
        await fetch(base + "/api/auth/session", {
          headers: { Cookie: sessionCookie },
        })
      ).text();
      assert.doesNotMatch(payload, /accounts\.flubot|token|password|email/);
      if (username === "fixture-student") {
        assert.equal(
          (
            await fetch(base + `/api/accounts/${ids.researcher}`, {
              headers: { Cookie: sessionCookie, "X-Role": "RESEARCHER" },
            })
          ).status,
          404,
        );
        const wrongRoom = await fetch(base + "/guru", {
          headers: { Cookie: sessionCookie },
        });
        // Next can send a streamed redirect with HTTP 200; only the student's room may appear.
        const wrongHtml = await wrongRoom.text();
        assert.doesNotMatch(wrongHtml, /Kenali perjalanan kelas Anda/);
        assert.ok(
          wrongRoom.url.endsWith("/siswa") || /url=\/siswa/.test(wrongHtml),
          "Server must redirect a student away from the teacher dashboard",
        );
      }
      const logout = await fetch(base + "/api/auth/sign-out", {
        method: "POST",
        headers: { Cookie: sessionCookie, Origin: base },
      });
      assert.equal(logout.status, 200);
      assert.equal(
        (
          await fetch(base + "/api/auth/session", {
            headers: { Cookie: sessionCookie },
          })
        ).status,
        401,
      );
    }
    const sessionCookie = cookie(await login("fixture-student"));
    await database.pool.query(
      "UPDATE auth_session SET expires_at=clock_timestamp()-interval '1 second'",
    );
    assert.equal(
      (
        await fetch(base + `/api/classes/${ids.classroom}`, {
          headers: { Cookie: sessionCookie },
        })
      ).status,
      401,
    );
    for (const path of ["sign-up/email", "register", "admin/create-user"]) {
      assert.equal(
        (
          await fetch(base + "/api/auth/" + path, {
            method: "POST",
            headers: { Origin: base, "Content-Type": "application/json" },
            body: JSON.stringify({ role: "RESEARCHER" }),
          })
        ).status,
        403,
      );
    }
    const instrumentId = JSON.parse(run("assessment",assessmentFixture(),["import"]).toString()).instrumentId;
    run("assessment",{runId:ids.run,phase:"PRE",instrumentId,durationSeconds:600,opensAt:new Date(Date.now()-10000).toISOString(),closesAt:new Date(Date.now()+3600000).toISOString()},["configure"]);
    const assessmentCookie=cookie(await login("fixture-student"));
    const callAssessment=async(method:string,path:string,body?:unknown)=>fetch(base+path,{method,headers:{Cookie:assessmentCookie,Origin:base,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
    assert.equal((await fetch(base+"/api/assessments")).status,401);
    const testPage = await fetch(base+"/siswa/tes",{headers:{Cookie:assessmentCookie}});
    assert.equal(testPage.status,200);
    const testHtml = await testPage.text();
    assert.equal((testHtml.match(/<aside class="dash-sidebar"/g) ?? []).length, 1);
    assert.equal((testHtml.match(/<header class="dash-topbar"/g) ?? []).length, 1);
    assert.equal((testHtml.match(/<main[ >]/g) ?? []).length, 1);
    assert.match(testHtml, /<strong>Diagnosis &amp; tes<\/strong>/);
    const begun=await callAssessment("POST","/api/assessments",{enrollmentId:ids.enrollment,phase:"PRE"});assert.equal(begun.status,200);
    let attempt=(await begun.json()).data;
    assert.doesNotMatch(JSON.stringify(attempt),/"key"|"category"|"results"|MSC|\bSC\b|\bLK\b/);
    for(let index=0;index<15;index++){
      if(index){const nav=await callAssessment("PATCH",`/api/assessments?id=${attempt.id}`,{action:"navigate",index,revision:attempt.revision});assert.equal(nav.status,200);attempt=(await nav.json()).data;}
      const saved=await callAssessment("PATCH",`/api/assessments?id=${attempt.id}`,{action:"save",revision:attempt.revision,itemId:attempt.items[index].id,response:{answer:"a",reason:"r",confident:true}});assert.equal(saved.status,200);attempt=(await saved.json()).data;
    }
    const submitted=await callAssessment("PATCH",`/api/assessments?id=${attempt.id}`,{action:"submit",revision:attempt.revision});assert.equal(submitted.status,200);
    const final=(await submitted.json()).data;assert.equal(final.status,"SUBMITTED");assert.equal(final.plan.length,3);assert.deepEqual(final.items,[]);
    assert.doesNotMatch(JSON.stringify(final),/"key"|"category"|"results"|MSC|\bSC\b|\bLK\b/);
    const after=(await (await fetch(base+"/api/dashboard",{headers:{Cookie:assessmentCookie}})).json()).data;
    assert.equal(after.plans.length,1);assert.doesNotMatch(JSON.stringify(after),/"key"|"category"|"results"|MSC|\bSC\b|\bLK\b/);
    run("learning-fixture",{runId:ids.run,fixture:true,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+60000).toISOString()});
    assert.equal((await fetch(base+"/api/learning")).status,401);
    const learningPage=await fetch(base+"/siswa/belajar",{headers:{Cookie:assessmentCookie}});
    assert.equal(learningPage.status,200);
    const learningHtml=await learningPage.text();
    assert.equal((learningHtml.match(/<aside class="dash-sidebar"/g)??[]).length,1);
    const begunLearning=await callAssessment("POST","/api/learning",{enrollmentId:ids.enrollment});assert.equal(begunLearning.status,200);
    let learning=(await begunLearning.json()).data;
    assert.equal((await fetch(base+"/api/dialogue?sessionId="+learning.id)).status,401);
    const chatCommand={sessionId:learning.id,revision:learning.revision,commandId:randomUUID(),message:"FIXTURE: jelaskan maksud kegiatan"};
    const queued=await callAssessment("POST","/api/dialogue",chatCommand);assert.equal(queued.status,200);
    const chatTurn=(await queued.json()).data;assert.equal(chatTurn.status,"QUEUED");
    const duplicate=await callAssessment("POST","/api/dialogue",chatCommand);assert.equal((await duplicate.json()).data.id,chatTurn.id);
    run("dialogue-worker",undefined,["--once"]);
    const chatHistory=await callAssessment("GET","/api/dialogue?sessionId="+learning.id);assert.equal(chatHistory.status,200);
    const messages=(await chatHistory.json()).data;assert.equal(messages[0].status,"DONE");assert.equal(messages[0].assessment,"UNASSESSABLE");assert.equal(messages[0].mode,"LIMITED");
    assert.doesNotMatch(JSON.stringify(messages),/sourceIds|digest|rubricVersion|"plan"|"mastery"/);
    const toCancel={...chatCommand,commandId:randomUUID()};assert.equal((await callAssessment("POST","/api/dialogue",toCancel)).status,200);
    assert.equal((await callAssessment("DELETE","/api/dialogue",{sessionId:learning.id,commandId:toCancel.commandId})).status,200);

    for(let step=0;step<9;step++){
      const reply=await callAssessment("PATCH",`/api/learning?id=${learning.id}`,{action:"submit",commandId:randomUUID(),revision:learning.revision,questionId:learning.questionId,evidence:Object.fromEntries(learning.fields.map((f:string)=>[f,"sesuai"]))});
      assert.equal(reply.status,200);learning=(await reply.json()).data;
      assert.doesNotMatch(JSON.stringify(learning),/"key"|"category"|"results"|"mastery"|\bMSC\b|\bSC\b|\bLK\b/);
    }
    assert.equal(learning.status,"COMPLETED");
    const resumedLearning=await callAssessment("GET",`/api/learning?id=${learning.id}`);
    assert.equal((await resumedLearning.json()).data.revision,9);
    console.log(
      "PASS: CLI provisioning; rendered login/three role pages; single persistent-layout shell markup and assessment breadcrumb; direct API/session/cookies; role spoof and sign-up rejection; logout and expiry; assessment import/configuration, 15-item save/navigation/submit and private dashboard plan; learning CLI, page, private transitions and persisted completion; materials authentication, student stage denial and NO_CORPUS; chat queue, idempotency, worker, limited response, history and cancellation over production HTTP.",
    );
  } finally {
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await once(server, "exit");
    }
    await database.pool.end();
  }
}

main().catch(() => {
  console.error(
    "Auth HTTP verification failed. Use a fresh test database, build with FLUBOT_VERIFY=1, and ensure port 3110 is free.",
  );
  process.exitCode = 1;
});
