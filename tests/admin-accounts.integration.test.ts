import { seedLegacySchedules } from "./support/legacy-schedules";
import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, afterAll, expect, it } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { bootstrapAdmin } from "../src/server/auth/bootstrap-admin";
import { createAuth } from "../src/server/auth/factory";
import { authHttp } from "../src/server/auth/http";
import { resolveIdentity, type Identity } from "../src/server/auth/identity";
import { accountsHttp } from "../src/server/admin/http";
import { registerAccount, manageAccount } from "../src/server/admin/accounts";
import { classesHttp } from "../src/server/classes/http";
import { registrationOptions } from "../src/server/admin/accounts";
import { createClass } from "../src/server/classes/service";
import { seedActivities } from "./support/activity-fixture";
const env = parseEnvironment(process.env);
requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Disposable test database required");
const db = createDatabase(env), origin = "http://127.0.0.1:3119";
const authEnv = { AUTH_BASE_URL: origin, AUTH_SECRET: randomBytes(48).toString("base64url") };
const auth = createAuth(db.db, authEnv), loginHandler = authHttp(db, auth, env, authEnv);
const password = randomBytes(24).toString("base64url");
let admin: Identity, cookie: string, teacher: string, classroom: string;
let fixture: Awaited<ReturnType<typeof seedActivities>>;
const identify = (headers: Headers) => resolveIdentity(db, auth, env, headers);
const handler = (id?: string) => accountsHttp(db, origin, identify, id);
function request(method = "GET", body?: unknown, session = cookie, query = "") {
  return new Request(`${origin}/api/admin/accounts${query}`, { method,
    headers: { origin, cookie: session, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function login(username: string, secret = password) {
  const res = await loginHandler(new Request(`${origin}/api/auth/sign-in/username`, { method: "POST",
    headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ username, password: secret }) }));
  return { res, cookie: res.headers.getSetCookie().map(c => c.split(";")[0]).join("; ") };
}
async function counts() {
  const result: Record<string, number> = {};
  for (const table of ["accounts", "auth_user", "auth_credential", "enrollments", "provisioning_audits"])
    result[table] = (await db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  return result;
}
beforeAll(async () => {
  if ((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount) throw Error("Refusing nonempty database");
  await migrate(db.db, { migrationsFolder: "drizzle" });
  await bootstrapAdmin(db, env, authEnv, { name: "Synthetic Admin", username: "synthetic-admin", password });
  cookie = (await login("synthetic-admin")).cookie;
  admin = (await identify(new Headers({ cookie })))!;
  const previousPassword = process.env.TEST_BROWSER_PASSWORD;
  process.env.TEST_BROWSER_PASSWORD = password;
  try { fixture = await seedActivities(db, env); }
  finally {
    if (previousPassword === undefined) delete process.env.TEST_BROWSER_PASSWORD;
    else process.env.TEST_BROWSER_PASSWORD = previousPassword;
  }
  teacher = (await registerAccount(db, admin, { role: "TEACHER", name: "Synthetic Teacher", username: "new-teacher", password })).id;
  classroom = (await createClass(db, admin, { name: "Synthetic class", teacherAccountId: teacher })).id;
});
afterAll(async () => { await db.pool.end(); });

it("denies anonymous and non-Admin access to every operation, including direct services", async () => {
  for (const actor of [null, fixture.researcher, fixture.teacher, fixture.student]) {
    const h = accountsHttp(db, origin, async () => actor);
    const detail = accountsHttp(db, origin, async () => actor, teacher);
    for (const res of [await h(request()), await h(request("POST", {})), await detail(request()), await detail(request("PATCH", { action: "disable" }))])
      expect(res.status).toBe(actor ? 403 : 401);
    await expect(registerAccount(db, actor, {})).rejects.toMatchObject({ status: actor ? 403 : 401 });
    await expect(manageAccount(db, actor, teacher, {})).rejects.toMatchObject({ status: actor ? 403 : 401 });
  }
  for (const username of ["activity-researcher", "activity-teacher", "activity-student"]) {
    const session = await login(username);
    expect(session.res.status).toBe(200);
    expect((await handler()(request("GET", undefined, session.cookie))).status).toBe(403);
    expect((await handler()(request("POST", {}, session.cookie))).status).toBe(403);
    expect((await handler(teacher)(request("PATCH", { action: "disable" }, session.cookie))).status).toBe(403);
  }
  expect((await handler()(request("GET", undefined, ""))).status).toBe(401);
  const foreign = request("POST", {}); foreign.headers.set("origin", "https://foreign.invalid");
  expect((await handler()(foreign)).status).toBe(403);
});
it("registers normalized usernames, profile names and protocol enrollment without changing Admin session", async () => {
  const res = await handler()(request("POST", { name: "Synthetic Student", username: "  NEW-Student  ", password, role: "STUDENT", classId: classroom }));
  expect(res.status).toBe(200); expect(res.headers.getSetCookie()).toHaveLength(0);
  const { data } = await res.json(); expect(Object.keys(data)).toEqual(["id"]);
  const row = (await db.pool.query(`SELECT a.username,u.name,e.study_group,e.class_id FROM accounts a
    JOIN auth_user u ON u.id=a.auth_user_id JOIN enrollments e ON e.account_id=a.id WHERE a.id=$1`, [data.id])).rows[0];
  expect(row).toEqual({ username: "new-student", name: "Synthetic Student", study_group: "EXPERIMENTAL", class_id: classroom });
  expect((await login("NEW-STUDENT")).res.status).toBe(200);
  expect((await identify(new Headers({ cookie })))?.sessionId).toBe(admin.sessionId);
  await expect(db.pool.query("INSERT INTO enrollments(account_id,class_id,research_run_id,study_group,is_fixture) SELECT account_id,class_id,research_run_id,study_group,is_fixture FROM enrollments WHERE account_id=$1", [data.id])).rejects.toMatchObject({ code: "23505" });
});
it("rejects invalid classes, fixture mismatch, inactive teachers, unassigned protocols, locked classes and extra fields", async () => {
  const input = { role: "STUDENT", name: "Synthetic", username: "rejected-student", password, classId: classroom };
  const before = await counts();
  for (const classId of ["bad", randomUUID(), fixture.old.classId])
    expect((await handler()(request("POST", { ...input, classId }))).status).toBe(classId === fixture.old.classId ? 409 : 400);
  for (const extra of [{ group: "CONTROL" }, { fixture: true }, { role: "ADMIN" }, { role: "RESEARCHER" }])
    expect((await handler()(request("POST", { ...input, ...extra }))).status).toBe(400);
  await db.pool.query("UPDATE accounts SET enabled=false WHERE id=$1", [teacher]);
  expect((await handler()(request("POST", input))).status).toBe(400);
  await db.pool.query("UPDATE accounts SET enabled=true WHERE id=$1", [teacher]);
  await db.pool.query("UPDATE classes SET is_fixture=true WHERE id=$1", [classroom]);
  expect((await handler()(request("POST", input))).status).toBe(400);
  await db.pool.query("UPDATE classes SET is_fixture=false WHERE id=$1", [classroom]);
  const run = randomUUID(), cl = randomUUID();
  await db.pool.query("INSERT INTO research_runs(id,code) VALUES($1,$2)", [run, `legacy-${run}`]);
  await db.pool.query("INSERT INTO classes(id,code,research_run_id,teacher_account_id) VALUES($1,$2,$3,$4)", [cl, `legacy-${cl}`, run, teacher]);
  expect((await handler()(request("POST", { ...input, classId: cl }))).status).toBe(400);
  expect(await counts()).toEqual(before);
});
it("serializes concurrent duplicate requests and never replaces credentials", async () => {
  const input = { role: "TEACHER", name: "Synthetic", username: "race-teacher", password };
  const before = await counts();
  const responses = await Promise.all([input, { ...input, username: " RACE-TEACHER " }].map(body => handler()(request("POST", body))));
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const after = await counts();
  for (const table of ["accounts", "auth_user", "auth_credential", "provisioning_audits"]) expect(after[table]).toBe(before[table] + 1);
  expect((await login("race-teacher")).res.status).toBe(200);
});
it("rolls back every registration write when domain, enrollment or audit insert fails", async () => {
  for (const table of ["auth_credential", "accounts", "enrollments", "provisioning_audits"]) {
    const before = await counts();
    await db.pool.query("CREATE FUNCTION fail_admin_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$");
    await db.pool.query(`CREATE TRIGGER fail_admin_test BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION fail_admin_test()`);
    try {
      expect((await handler()(request("POST", { role: "STUDENT", name: "Synthetic", username: "rollback-student", password, classId: classroom }))).status).toBe(500);
      expect(await counts()).toEqual(before);
    } finally {
      await db.pool.query(`DROP TRIGGER fail_admin_test ON ${table}`);
      await db.pool.query("DROP FUNCTION fail_admin_test()");
    }
  }
});
it("lists and searches with bounded pagination and safe detail projections", async () => {
  const res = await handler()(request("GET", undefined, cookie, "?q=Synthetic%20Teacher&page=1"));
  const { data } = await res.json(); expect(data.accounts).toHaveLength(1);
  const detail = await (await handler(teacher)(request())).json();
  expect(Object.keys(detail.data).sort()).toEqual(["id", "username", "name", "role", "enabled", "fixture", "createdAt"].sort());
  expect(JSON.stringify(detail)).not.toContain(password);
  expect((await handler()(request("GET", undefined, cookie, "?page=0"))).status).toBe(400);
  expect((await handler()(request("GET", undefined, cookie, "?page=999"))).status).toBe(200);
  expect((await handler(admin.id)(request())).status).toBe(404);
  for (const id of [admin.id, fixture.researcher.id])
    expect((await handler(id)(request("PATCH", { action: "disable" }))).status).toBe(404);
});
it("atomically resets passwords and revokes target sessions, preserving Admin and history", async () => {
  await db.pool.query("DELETE FROM login_throttle"); // Isolate this session-revocation scenario from earlier logins.
  const target = (await db.pool.query("SELECT id FROM accounts WHERE username='new-student'")).rows[0].id;
  const first = await login("new-student"), second = await login("new-student");
  const next = randomBytes(24).toString("base64url");
  expect((await handler(target)(request("PATCH", { action: "reset-password", password: next }))).status).toBe(200);
  for (const session of [first.cookie, second.cookie]) expect(await identify(new Headers({ cookie: session }))).toBeNull();
  expect((await login("new-student")).res.status).toBe(401);
  const fresh = await login("new-student", next); expect(fresh.res.status).toBe(200);
  expect((await handler(target)(request("PATCH", { action: "disable" }))).status).toBe(200);
  expect(await identify(new Headers({ cookie: fresh.cookie }))).toBeNull();
  expect((await login("new-student", next)).res.status).toBe(401);
  expect((await db.pool.query("SELECT 1 FROM enrollments WHERE account_id=$1", [target])).rowCount).toBe(1);
  expect((await identify(new Headers({ cookie })))?.sessionId).toBe(admin.sessionId);
  expect((await handler(target)(request("DELETE"))).status).toBe(403);
  const audits = (await db.pool.query("SELECT details FROM provisioning_audits WHERE channel='ADMIN_UI' AND action LIKE 'ACCOUNT_%'")).rows;
  expect(audits.length).toBeGreaterThan(0);
  for (const audit of audits) expect(audit.details).toEqual({ actorId: admin.id });
});
it("rolls back password change and session revocation if the audit fails", async () => {
  const session = await login("new-teacher"), next = randomBytes(24).toString("base64url");
  await db.pool.query("CREATE FUNCTION fail_admin_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$");
  await db.pool.query("CREATE TRIGGER fail_admin_test BEFORE INSERT ON provisioning_audits FOR EACH ROW EXECUTE FUNCTION fail_admin_test()");
  try {
    expect((await handler(teacher)(request("PATCH", { action: "reset-password", password: next }))).status).toBe(500);
    expect((await handler(teacher)(request("PATCH", { action: "disable" }))).status).toBe(500);
    expect((await db.pool.query("SELECT enabled FROM accounts WHERE id=$1", [teacher])).rows[0].enabled).toBe(true);
    expect(await identify(new Headers({ cookie: session.cookie }))).not.toBeNull();
    expect((await login("new-teacher")).res.status).toBe(200);
    expect((await login("new-teacher", next)).res.status).toBe(401);
  } finally {
    await db.pool.query("DROP TRIGGER fail_admin_test ON provisioning_audits");
    await db.pool.query("DROP FUNCTION fail_admin_test()");
  }
});
it("serializes reset against in-flight old-password login", async () => {
  const target = await registerAccount(db, admin, { role: "TEACHER", name: "Synthetic", username: "login-race", password });
  const next = randomBytes(24).toString("base64url");
  const [signedIn] = await Promise.all([login("login-race"), manageAccount(db, admin, target.id, { action: "reset-password", password: next })]);
  if (signedIn.res.ok) expect(await identify(new Headers({ cookie: signedIn.cookie }))).toBeNull();
  expect((await login("login-race")).res.status).toBe(401);
  expect((await login("login-race", next)).res.status).toBe(200);
});
it("locks membership when participation arrives concurrently, even without an open schedule", async () => {
  const cl = await createClass(db, admin, { name: "Synthetic concurrent class", teacherAccountId: teacher });
  const member = await registerAccount(db, admin, { role: "STUDENT", name: "Synthetic", username: "participating-student", password, classId: cl.id });
  const c = await db.pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO participation_sessions(enrollment_id,research_run_id,is_fixture) SELECT id,research_run_id,false FROM enrollments WHERE account_id=$1", [member.id]);
    const pending = registerAccount(db, admin, { role: "STUDENT", name: "Synthetic", username: "late-student", password, classId: cl.id });
    const rejected = expect(pending).rejects.toMatchObject({ code: "CLASS_LOCKED" });
    await c.query("COMMIT");
    await rejected;
    expect((await db.pool.query("SELECT 1 FROM accounts WHERE username='late-student'")).rowCount).toBe(0);
  } finally { await c.query("ROLLBACK"); c.release(); }
});
it("paginates without exposing extra rows or privileged accounts", async () => {
  await db.pool.query("INSERT INTO accounts(username,role) SELECT 'page-synthetic-' || lpad(n::text,2,'0'),'TEACHER' FROM generate_series(1,23) n");
  const page = async (n: number) => (await (await handler()(request("GET", undefined, cookie, `?q=page-synthetic&page=${n}`))).json()).data;
  const first = await page(1), second = await page(2);
  expect(first.accounts).toHaveLength(20); expect(first.hasMore).toBe(true);
  expect(second.accounts).toHaveLength(3); expect(second.hasMore).toBe(false);
  expect(new Set([...first.accounts, ...second.accounts].map(a => a.id)).size).toBe(23);
});

it("filters eligible class choices and keeps old endpoints and SQL moves locked after schedule changes", async () => {
  const runId = randomUUID();
  await db.pool.query("INSERT INTO research_runs(id,code,protocol_version) VALUES($1,$2,'confirmation-2026-12-15')", [runId, `lock-${runId}`]);
  const cl = await createClass(db, admin, { name: "Synthetic lock class", researchRunId: runId, teacherAccountId: teacher });
  const other = await createClass(db, admin, { name: "Synthetic other class", researchRunId: runId, teacherAccountId: teacher });
  const member = await registerAccount(db, admin, { role: "STUDENT", name: "Synthetic", username: "lock-student", password, classId: cl.id });
  expect((await registrationOptions(db, admin)).classes.some(c => c.id === cl.id)).toBe(true);
  await db.pool.query("INSERT INTO assessment_configs(run_id,phase,instrument_id,duration_seconds,opens_at,closes_at,allow_owner_draft) SELECT $1,phase,instrument_id,duration_seconds,opens_at,closes_at,allow_owner_draft FROM assessment_configs WHERE run_id=$2 AND phase='PRE'", [runId, fixture.old.runId]);
  await seedLegacySchedules(db,runId);
  expect((await registrationOptions(db, admin)).classes.some(c => c.id === cl.id)).toBe(false);
  await expect(db.pool.query("UPDATE assessment_configs SET opens_at=clock_timestamp()+interval '1 day',closes_at=clock_timestamp()+interval '2 days' WHERE run_id=$1", [runId])).rejects.toThrow();
  await seedLegacySchedules(db,runId);
  expect((await registrationOptions(db, admin)).classes.some(c => c.id === cl.id)).toBe(false);
  const oldEndpoint = classesHttp(db, origin, identify, cl.id);
  expect((await oldEndpoint(request("POST", { accountIds: [fixture.student.id], group: "EXPERIMENTAL" }))).status).toBe(409);
  await expect(db.pool.query("UPDATE enrollments SET class_id=$1 WHERE account_id=$2", [other.id, member.id])).rejects.toMatchObject({ constraint: "class_membership_locked" });
  await expect(db.pool.query("DELETE FROM enrollments WHERE account_id=$1", [member.id])).rejects.toMatchObject({ constraint: "class_membership_locked" });
  await db.pool.query("UPDATE classes SET membership_locked=true WHERE id=$1", [cl.id]);
  await expect(db.pool.query("UPDATE classes SET membership_locked=false WHERE id=$1", [cl.id])).rejects.toMatchObject({ constraint: "class_membership_locked" });
  expect((await db.pool.query("SELECT class_id FROM enrollments WHERE account_id=$1", [member.id])).rows[0].class_id).toBe(cl.id);
});
