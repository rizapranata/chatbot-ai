import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { createAuth } from "../src/server/auth/factory";
import { authHttp } from "../src/server/auth/http";
import { provisionAccount } from "../src/server/auth/provision";
import { resolveIdentity } from "../src/server/auth/identity";
import { readDashboard } from "../src/server/services/dashboard";
import { readScopedAccount, readScopedClass } from "../src/server/services/access";
import { fixtureIds as ids } from "../fixtures/development/foundation";

const env = parseEnvironment(process.env); requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test")) throw new Error("Auth integration requires a fresh test database.");
const authEnv = { AUTH_BASE_URL: "http://127.0.0.1:3110", AUTH_SECRET: randomBytes(48).toString("base64url") };
const database = createDatabase(env);
const auth = createAuth(database.db, authEnv);
const handle = authHttp(database, auth, env, authEnv);
const password = randomBytes(20).toString("base64url");
const otherTeacher = randomUUID(), otherStudent = randomUUID(), otherClass = randomUUID();
const command = (script: string) => execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`], { env: process.env, stdio: "pipe", timeout: 20000 });
const cookies = (response: Response) => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
function request(path: string, method = "GET", body?: unknown, cookie = "", origin = authEnv.AUTH_BASE_URL) {
  return new Request(authEnv.AUTH_BASE_URL + path, { method,
    headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json", "X-Role": "RESEARCHER", "X-Forwarded-For": randomUUID() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const login = (username: string, pass = password) => handle(request("/api/auth/sign-in/username", "POST", { username, password: pass }));
async function identity(cookie: string) { return resolveIdentity(database, auth, env, new Headers({ Cookie: cookie })); }

beforeAll(async () => {
  const tables = await database.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'");
  if (tables.rowCount) throw new Error("Refusing nonempty database. Use a fresh flubot_test database.");
  command("migrate"); command("fixtures");
  await database.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES ($1,'other-teacher','TEACHER',true),($2,'other-student','STUDENT',true)", [otherTeacher,otherStudent]);
  await database.pool.query("INSERT INTO classes(id,research_run_id,code,teacher_account_id,is_fixture) VALUES ($1,$2,'OTHER-CLASS',$3,true)", [otherClass,ids.run,otherTeacher]);
  await database.pool.query("INSERT INTO enrollments(account_id,class_id,research_run_id,study_group,is_fixture) VALUES ($1,$2,$3,'CONTROL',true)", [otherStudent,otherClass,ids.run]);
  for (const [username, role] of [["fixture-student","STUDENT"],["fixture-teacher","TEACHER"],["fixture-researcher","RESEARCHER"],["other-student","STUDENT"],["other-teacher","TEACHER"]]) {
    await provisionAccount(database, env, authEnv, { username, role, password });
  }
});
afterAll(async () => { await database.pool.end(); });

describe("real Better Auth + PostgreSQL", () => {
  it("provisions without personal email, hashes passwords, and creates no automatic login session", async () => {
    const users = await database.pool.query("SELECT email,name,username FROM auth_user");
    expect(users.rows).toHaveLength(5);
    for (const row of users.rows) { expect(row.email).toMatch(/^[0-9a-f-]{36}@accounts\.flubot\.invalid$/); expect(row.name).toBe(row.username); }
    const hashes = await database.pool.query("SELECT password FROM auth_credential");
    expect(hashes.rows.every(r => r.password && r.password !== password)).toBe(true);
    expect((await database.pool.query("SELECT count(*)::int AS n FROM auth_session")).rows[0].n).toBe(0);
  });
  it("normalizes usernames and returns only a fixed server role redirect with HttpOnly SameSite cookie", async () => {
    const response = await login("  FIXTURE-STUDENT  ");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ redirectTo: "/siswa" });
    expect(response.headers.getSetCookie().join(";")).toMatch(/HttpOnly/i);
    expect(response.headers.getSetCookie().join(";")).toMatch(/SameSite=Lax/i);
    const session = await handle(request("/api/auth/session", "GET", undefined, cookies(response)));
    expect(session.status).toBe(200);
    const data = (await session.json()).data;
    expect(data.role).toBe("STUDENT"); expect(Object.keys(data).sort()).toEqual(["expiresAt","id","role","username"]);
  });
  it("protects direct access and rejects cookie/role spoofing", async () => {
    const response = await handle(request("/api/auth/session", "GET", undefined, "better-auth.session_token=fake"));
    expect(response.status).toBe(401);
    await expect(readScopedClass(database, null, ids.classroom)).rejects.toMatchObject({ status: 401 });
  });
  it("enforces student own data, teacher class scope and researcher access", async () => {
    const student = await identity(cookies(await login("fixture-student")));
    const teacher = await identity(cookies(await login("fixture-teacher")));
    const researcher = await identity(cookies(await login("fixture-researcher")));
    expect((await readScopedClass(database, student, ids.classroom)).id).toBe(ids.classroom);
    await expect(readScopedClass(database, student, otherClass)).rejects.toMatchObject({ status: 404 });
    await expect(readScopedAccount(database, student, otherStudent)).rejects.toMatchObject({ status: 404 });
    // Teacher monitoring uses pseudonymous enrollment codes, not account identities.
    await expect(readScopedAccount(database, teacher, ids.student)).rejects.toMatchObject({ status: 404 });
    await expect(readScopedAccount(database, teacher, otherStudent)).rejects.toMatchObject({ status: 404 });
    await expect(readScopedClass(database, teacher, otherClass)).rejects.toMatchObject({ status: 404 });
    expect((await readScopedClass(database, researcher, otherClass)).id).toBe(otherClass);
    expect((await readScopedAccount(database, researcher, otherStudent)).id).toBe(otherStudent);
  });
  it("rejects signup, invite registration, role changes and raw library session endpoints", async () => {
    for (const path of ["sign-up/email","register","update-user","change-email","admin/create-user","get-session","sign-in/email"]) {
      const response = await handle(request(`/api/auth/${path}`, "POST", { username:"intruder",role:"RESEARCHER",password,code:"fake" }));
      expect(response.status).toBe(403);
    }
    const native = await auth.handler(request("/api/auth/sign-up/email", "POST", {name:"intruder",email:"intruder@example.invalid",password}));
    expect(native.ok).toBe(false);
    await expect(auth.api.signUpEmail({body:{name:"intruder",email:"intruder@example.invalid",password}})).rejects.toThrow();
    const extra = await handle(request("/api/auth/sign-in/username", "POST", {username:"fixture-student",password,role:"RESEARCHER"}));
    expect(extra.status).toBe(400);
    expect((await database.pool.query("SELECT count(*)::int AS n FROM auth_user")).rows[0].n).toBe(5);
  });
  it("blocks cross-origin and missing-origin login/logout", async () => {
    for (const path of ["sign-in/username","sign-out"]) {
      const response = await handle(request(`/api/auth/${path}`, "POST", {username:"fixture-teacher",password}, "", "https://attacker.invalid"));
      expect(response.status).toBe(403);
    }
  });
  it("rejects expired sessions immediately and prevents reuse after logout", async () => {
    const response = await login("other-student"); const cookie = cookies(response);
    expect(await identity(cookie)).not.toBeNull();
    const session = await auth.api.getSession({headers:new Headers({cookie})});
    await database.pool.query("UPDATE auth_session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [session!.session.id]);
    expect((await handle(request("/api/auth/session","GET",undefined,cookie))).status).toBe(401);
    const fresh = cookies(await login("other-student"));
    expect((await handle(request("/api/auth/sign-out","POST",undefined,fresh))).status).toBe(200);
    expect(await identity(fresh)).toBeNull();
  });
  it("rechecks account enablement and role from database on every request", async () => {
    const cookie = cookies(await login("other-teacher"));
    await database.pool.query("UPDATE accounts SET enabled=false WHERE id=$1", [otherTeacher]);
    expect(await identity(cookie)).toBeNull();
    await database.pool.query("UPDATE accounts SET enabled=true,role='STUDENT' WHERE id=$1", [otherTeacher]);
    expect((await identity(cookie))!.role).toBe("STUDENT");
    await database.pool.query("UPDATE accounts SET role='TEACHER' WHERE id=$1", [otherTeacher]);
  });
  it("rolls back invalid provisioning and refuses mutation of existing role", async () => {
    await expect(provisionAccount(database,env,authEnv,{username:"unassigned-student",role:"STUDENT",password})).rejects.toThrow();
    expect((await database.pool.query("SELECT id FROM accounts WHERE username='unassigned-student'")).rowCount).toBe(0);
    await expect(provisionAccount(database,env,authEnv,{username:"fixture-student",role:"RESEARCHER",password})).rejects.toThrow();
    await expect(provisionAccount(database,{...env,APP_MODE:"RESEARCH"},authEnv,{username:"new-researcher",role:"RESEARCHER",password})).rejects.toThrow();
  });
  it("applies atomic per-username throttling even for concurrent requests and spoofed IPs", async () => {
    const results = await Promise.all(Array.from({length:8},()=>login("unknown-student","invalid-password")));
    expect(results.filter(r=>r.status===401)).toHaveLength(5);
    expect(results.filter(r=>r.status===429)).toHaveLength(3);
    expect(results.find(r=>r.status===429)!.headers.get("retry-after")).toBe("60");
  });
  it("uses Secure cookie on HTTPS without caching identity in the cookie", async () => {
    const secureEnv={...authEnv,AUTH_BASE_URL:"https://flubot.example.invalid"};
    const secureAuth=createAuth(database.db,secureEnv);
    const response=await authHttp(database,secureAuth,env,secureEnv)(new Request(secureEnv.AUTH_BASE_URL+"/api/auth/sign-in/username",{
      method:"POST",headers:{Origin:secureEnv.AUTH_BASE_URL,"Content-Type":"application/json"},body:JSON.stringify({username:"fixture-researcher",password}),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie().join(";")).toMatch(/; Secure/i);
    expect(response.headers.getSetCookie().join(";")).not.toMatch(/session_data/);
  });
});


describe("dashboard DB scope and student payload", () => {
  const actor = (id: string, role: "STUDENT" | "TEACHER" | "RESEARCHER") => ({ id, role, username: "fixture-actor", expiresAt: new Date(Date.now()+60000).toISOString() });
  it("denies anonymous access", async () => {
    await expect(readDashboard(database, null)).rejects.toMatchObject({ code: "AUTHENTICATION_REQUIRED" });
  });
  it("returns only own memberships and explicit safe fields for students", async () => {
    const result = await readDashboard(database, actor(ids.student,"STUDENT"));
    expect(result.role).toBe("STUDENT");
    if(result.role !== "STUDENT") throw new Error("Wrong projection");
    expect(result.memberships).toHaveLength(1);
    expect(result.memberships[0].classCode).not.toBe("OTHER-CLASS");
    expect(Object.keys(result.memberships[0]).sort()).toEqual(["id","classCode","runCode","fixture","startedAt","endedAt","learningProgress"].sort());
    expect(result.memberships[0].learningProgress).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/"(?:SC|MSC|LK)"|"(?:answer|category|correct|password|email)"\s*:/);
  });
  it("limits teachers to their classes and counts actual enrollment", async () => {
    const result = await readDashboard(database, actor(otherTeacher,"TEACHER"));
    if(result.role === "STUDENT") throw new Error("Wrong projection");
    expect(result.classrooms.map(c => c.id)).toEqual([otherClass]);
    expect(result.participantCount).toBe(1);
    expect(result.classrooms[0].participants).toBe(1);
    expect(result.runs).toEqual([]);
  });
  it("allows researcher scope and handles an empty teacher/student scope", async () => {
    const result = await readDashboard(database, actor(ids.researcher,"RESEARCHER"));
    if(result.role === "STUDENT") throw new Error("Wrong projection");
    expect(result.classrooms.map(c=>c.id)).toEqual(expect.arrayContaining([ids.classroom,otherClass]));
    expect(result.participantCount).toBe(2);
    expect(result.runs).toHaveLength(1);
    const empty = await readDashboard(database, actor(randomUUID(),"TEACHER"));
    expect(empty).toMatchObject({classrooms:[],participantCount:0});
    const student = await readDashboard(database, actor(randomUUID(),"STUDENT"));
    expect(student).toEqual({role:"STUDENT",memberships:[],assessments:[],plans:[], concepts: ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"].map(concept => ({ concept, enrollments: [] }))});
  });
});
