import { accountsHttp } from "../src/server/admin/http";
import { assessmentHttp } from "../src/server/assessment/http";
import { learningHttp } from "../src/server/learning/http";
import type { AttemptView } from "../src/features/assessment/contracts";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, afterAll, expect, it } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { bootstrapAdmin } from "../src/server/auth/bootstrap-admin";
import { provisionAccount } from "../src/server/auth/provision";
import { createAuth } from "../src/server/auth/factory";
import { authHttp } from "../src/server/auth/http";
import { resolveIdentity, type Identity } from "../src/server/auth/identity";
import { readDashboard } from "../src/server/services/dashboard";
import { readScopedAccount, readScopedClass } from "../src/server/services/access";
import { classDetail, classOptions, listClasses, createClass, addParticipants } from "../src/server/classes/service";
import { classesHttp } from "../src/server/classes/http";
import { activityCatalog, createActivity, currentResearchSchedule, listActivities } from "../src/server/activities/service";
import { activitiesHttp } from "../src/server/activities/http";
import { readRunReadiness } from "../src/server/run-readiness/service";
import { schedules } from "../src/server/assessment/schedule";
import { posttestHttp } from "../src/server/assessment/posttest-http";
import { monitoringHttp } from "../src/server/monitoring/http";
import { identities, participantRoster, readMonitoring, addNote } from "../src/server/monitoring/service";
import { managementHttp } from "../src/server/materials/management-http";
import { processMaterialJob } from "../src/server/materials/management-worker";
import { searchMaterials } from "../src/server/materials/retrieval";
import { startAttempt } from "../src/server/assessment/service";
import { startLearning } from "../src/server/learning/service";
import { seedActivities } from "./support/activity-fixture";
import { syntheticPdf } from "../fixtures/development/pdf";

const env = parseEnvironment(process.env);
requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Fresh test database required.");
const db = createDatabase(env);
const origin = "http://127.0.0.1:3119";
const authEnv = { AUTH_BASE_URL: origin, AUTH_SECRET: randomBytes(48).toString("base64url") };
const auth = createAuth(db.db, authEnv), authHandler = authHttp(db, auth, env, authEnv);
const password = randomBytes(24).toString("base64url");
let admin: Identity, adminCookie: string;
let fixture: Awaited<ReturnType<typeof seedActivities>>;
let classroom: string, runId: string, enrollment: string;
let legacyRows: { id: string; role: string; username: string }[];
let storage: string;
const previousStorage = process.env.MATERIAL_STORAGE_DIR;
const identify = (headers: Headers) => resolveIdentity(db, auth, env, headers);
function request(path: string, method = "GET", body?: unknown, cookie = adminCookie) {
  return new Request(origin + path, { method, headers: { origin, cookie, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

beforeAll(async () => {
  if ((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount)
    throw Error("Refusing nonempty test database.");
  // Install the actual pre-Admin migration chain, insert legacy roles, then upgrade.
  const folder = await mkdtemp(join(tmpdir(), "flubot-admin-upgrade-"));
  try {
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.filter((e: { idx: number }) => e.idx < 14);
    await mkdir(join(folder, "meta"));
    await writeFile(join(folder, "meta/_journal.json"), JSON.stringify(journal));
    for (const entry of journal.entries) await copyFile(`drizzle/${entry.tag}.sql`, join(folder, `${entry.tag}.sql`));
    await migrate(db.db, { migrationsFolder: folder });
  } finally { await rm(folder, { recursive: true, force: true }); }
  for (const role of ["STUDENT", "TEACHER", "RESEARCHER"])
    await db.pool.query("INSERT INTO accounts(username,role,is_fixture) VALUES($1,$2,true)", [`legacy-${role.toLowerCase()}`, role]);
  legacyRows = (await db.pool.query("SELECT id,role,username FROM accounts ORDER BY username")).rows;
  await migrate(db.db, { migrationsFolder: "drizzle" });
  storage = await mkdtemp(join(tmpdir(), "flubot-admin-materials-"));
  process.env.MATERIAL_STORAGE_DIR = storage;
});
afterAll(async () => {
  await db.pool.end();
  if (storage) await rm(storage, { recursive: true, force: true });
  if (previousStorage === undefined) delete process.env.MATERIAL_STORAGE_DIR;
  else process.env.MATERIAL_STORAGE_DIR = previousStorage;
});

it("upgrades real legacy role data and keeps the migration idempotent", async () => {
  expect((await db.pool.query("SELECT id,role,username FROM accounts ORDER BY username")).rows).toEqual(legacyRows);
  expect((await db.pool.query("SELECT enum_range(NULL::account_role)::text AS roles")).rows[0].roles).toBe("{STUDENT,TEACHER,RESEARCHER,ADMIN}");
  await migrate(db.db, { migrationsFolder: "drizzle" });
  expect((await db.pool.query("SELECT count(*)::int AS n FROM accounts")).rows[0].n).toBe(3);
});

it("rolls back library credentials on domain failure and bootstraps once in a verified RESEARCH environment", async () => {
  await expect(bootstrapAdmin(db, env, authEnv, { name: "Synthetic", username: "legacy-teacher", password })).rejects.toThrow();
  for (const table of ["auth_user", "auth_credential", "auth_session", "provisioning_audits"])
    expect((await db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
  await expect(bootstrapAdmin(db, { ...env, APP_MODE: "RESEARCH" }, authEnv, { name: "Synthetic", username: "admin-invalid", password })).rejects.toThrow();
  await db.pool.query("UPDATE database_environment SET mode='RESEARCH' WHERE id=1");
  const researchEnv = { ...env, APP_MODE: "RESEARCH" as const };
  const results = await Promise.allSettled(["synthetic-admin-a", "synthetic-admin-b"].map(username =>
    bootstrapAdmin(db, researchEnv, { ...authEnv, AUTH_BASE_URL: "https://synthetic.example.invalid" }, { name: "Synthetic Admin", username, password })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
  expect((await db.pool.query("SELECT count(*)::int AS n FROM auth_session")).rows[0].n).toBe(0);
  const row = (await db.pool.query("SELECT id,username,is_fixture FROM accounts WHERE role='ADMIN'")).rows[0];
  expect(row.is_fixture).toBe(false);
  await db.pool.query("UPDATE accounts SET enabled=false WHERE id=$1", [row.id]);
  await expect(bootstrapAdmin(db, researchEnv, { ...authEnv, AUTH_BASE_URL: "https://synthetic.example.invalid" }, { name: "Synthetic", username: "second-admin", password })).rejects.toThrow();
  await db.pool.query("UPDATE accounts SET enabled=true WHERE id=$1", [row.id]);
  await db.pool.query("UPDATE database_environment SET mode='DEVELOPMENT' WHERE id=1");
  const response = await authHandler(request("/api/auth/sign-in/username", "POST", { username: row.username, password }, ""));
  expect(response.status).toBe(200);
  expect((await response.json()).data.redirectTo).toBe("/admin");
  adminCookie = response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  admin = (await identify(new Headers({ cookie: adminCookie })))!;
  expect(admin.role).toBe("ADMIN");
  const audit = (await db.pool.query("SELECT details FROM provisioning_audits WHERE action='ADMIN_BOOTSTRAPPED'")).rows;
  expect(audit).toEqual([{ details: { actor: "TRUSTED_OPERATOR", mode: "RESEARCH" } }]);
  fixture = await seedActivities(db, env);
});

it("preserves public registration restrictions and never adds Admin to development provisioning", async () => {
  for (const path of ["sign-up/email", "register", "admin/create-user", "update-user"])
    expect((await authHandler(request(`/api/auth/${path}`, "POST", { role: "ADMIN" }))).status).toBe(403);
  expect((await auth.handler(request("/api/auth/sign-up/email", "POST", { name: "Synthetic", email: "synthetic@example.invalid", password }))).ok).toBe(false);
  await expect(provisionAccount(db, env, authEnv, { username: "illegal-admin", role: "ADMIN", password })).rejects.toThrow();
  expect((await authHandler(request("/api/auth/session"))).status).toBe(200);
  expect((await identify(new Headers({ cookie: adminCookie })))?.role).toBe("ADMIN");
  await db.pool.query("UPDATE accounts SET is_fixture=true WHERE id=$1", [admin.id]);
  await db.pool.query("UPDATE database_environment SET mode='RESEARCH' WHERE id=1");
  expect(await resolveIdentity(db, auth, { ...env, APP_MODE: "RESEARCH" }, new Headers({ cookie: adminCookie }))).toBeNull();
  await db.pool.query("UPDATE database_environment SET mode='DEVELOPMENT' WHERE id=1");
  await db.pool.query("UPDATE accounts SET is_fixture=false WHERE id=$1", [admin.id]);
});

it("shares research queries, class mutations, catalog, readiness and schedule preparation", async () => {
  for (const actor of [admin, fixture.researcher]) {
    const dashboard = await readDashboard(db, actor);
    expect(dashboard.role).toBe(actor.role);
    if (dashboard.role === "STUDENT") throw Error("Wrong projection");
    expect(dashboard.runs.length).toBeGreaterThan(0);
    expect((await readScopedClass(db, actor, fixture.old.classId)).id).toBe(fixture.old.classId);
    expect((await readScopedAccount(db, actor, fixture.student.id)).id).toBe(fixture.student.id);
    expect((await listClasses(db, actor)).classes.length).toBeGreaterThan(0);
    expect((await classDetail(db, actor, fixture.old.classId)).participants).toBe(1);
    expect((await classOptions(db, actor)).teachers.length).toBeGreaterThan(0);
    expect((await activityCatalog(db, env, actor)).instruments).toHaveLength(2);
    expect((await listActivities(db, env, actor)).activities.length).toBeGreaterThan(0);
    expect((await readRunReadiness(db, env, actor)).role).toBe(actor.role);
  }
  classroom = (await createClass(db, admin, { name: "Synthetic Admin Class", teacherAccountId: fixture.teacher.id })).id;
  const current = (await currentResearchSchedule(db, env, admin))!;
  runId = current.id;
  await addParticipants(db, admin, classroom, { accountIds: [fixture.student.id], group: "EXPERIMENTAL" });
  enrollment = (await db.pool.query("SELECT id FROM enrollments WHERE class_id=$1", [classroom])).rows[0].id;
  await expect(addParticipants(db, admin, classroom, { accountIds: [fixture.student.id], group: "CONTROL" })).rejects.toMatchObject({ code: "CLASS_GROUP_INVALID" });
  await createActivity(db, env, admin, {
    requestId: randomUUID(), targetRunId: runId, classIds: [classroom], expectedRevisions: { [classroom]: 0 }, name: current.code, learningSourceRunId: fixture.old.runId,
    preInstrumentId: fixture.pre, postInstrumentId: fixture.post, materialIndexId: fixture.index,
    allowOwnerDraft: true, copyDialogue: true, copyFollowup: false,
    pre: { opensAt: "2035-01-01T08:00:00+07:00", closesAt: "2035-01-01T09:00:00+07:00", durationMinutes: 45 },
    meetings: [{ opensAt: "2035-01-01T09:00:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }],
    post: { opensAt: "2035-01-01T10:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00", durationMinutes: 45 },
  });
  expect((await currentResearchSchedule(db, env, fixture.researcher))?.scheduled).toBe(true);
  const release = { classId: classroom, opensAt: "2035-01-01T10:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00" };
  expect(await schedules(db, env, admin, release)).toEqual({ released: true });
  expect(await schedules(db, env, fixture.researcher, release)).toEqual({ released: true });
  expect(await schedules(db, env, fixture.teacher, release)).toEqual({ released: true });
  expect((await db.pool.query("SELECT channel FROM provisioning_audits WHERE action='CLASS_CREATED' AND subject_id=$1", [classroom])).rows[0].channel).toBe("ADMIN_UI");
});

it("shares monitoring identities, emergency notes and exports without giving teachers new scope", async () => {
  const code = `P-${enrollment}`;
  for (const actor of [admin, fixture.researcher]) {
    expect((await participantRoster(db, actor, classroom))[0].code).toBe(code);
    await identities(db, actor, classroom, { code, name: "Synthetic Participant" });
    await addNote(db, actor, { classId: classroom, code, commandId: randomUUID(), kind: "CONCEPT_ASSISTANCE", body: "Synthetic note" });
    expect((await readMonitoring(db, actor, classroom)).participants).toHaveLength(1);
    const handler = monitoringHttp(db, origin, async () => actor);
    for (const kind of ["view", "tests", "summary", "audit", "roster", "identities"])
      expect((await handler(request(`/api/monitoring?classId=${classroom}&kind=${kind}`))).status).toBe(200);
  }
  expect((await participantRoster(db, fixture.teacher, classroom))[0]).toMatchObject({ code, name: "Synthetic Participant" });
  await expect(participantRoster(db, { ...fixture.teacher, id: randomUUID() }, classroom)).rejects.toMatchObject({ status: 404 });
  await expect(identities(db, fixture.teacher, classroom)).rejects.toMatchObject({ status: 403 });
  await expect(addNote(db, fixture.teacher, { classId: classroom, code, commandId: randomUUID(), kind: "CONCEPT_ASSISTANCE", body: "Synthetic" })).rejects.toMatchObject({ status: 403 });
  const stranger = { ...fixture.teacher, id: randomUUID() };
  expect((await listClasses(db, stranger)).classes).toEqual([]);
  expect(await schedules(db, env, stranger)).toEqual([]);
  await expect(classDetail(db, stranger, classroom)).rejects.toMatchObject({ status: 404 });
  await expect(readMonitoring(db, stranger, classroom)).rejects.toMatchObject({ status: 404 });
});

it("uses real Admin session at HTTP boundaries and denies students, teachers and anonymous research mutations", async () => {
  for (const [handler, path] of [
    [classesHttp(db, origin, identify), "/api/class-management"],
    [activitiesHttp(db, env, origin, identify), "/api/activities?catalog=1"],
    [posttestHttp(db, env, origin, identify, "schedule"), "/api/posttest-schedules"],
    [monitoringHttp(db, origin, identify), `/api/monitoring?classId=${classroom}&kind=roster`],
    [managementHttp(db, env, origin, identify), "/api/research/materials?resource=runs"],
  ] as const) {
    expect((await handler(request(path))).status).toBe(200);
    expect((await handler(request(path, "GET", undefined, ""))).status).toBe(401);
  }
  for (const actor of [fixture.teacher, fixture.student]) {
    expect((await activitiesHttp(db, env, origin, async () => actor)(request("/api/activities"))).status).toBe(403);
    expect((await classesHttp(db, origin, async () => actor)(request("/api/class-management", "POST", {}))).status).toBe(403);
    expect((await managementHttp(db, env, origin, async () => actor)(request("/api/research/materials"))).status).toBe(403);
  }
  for (const actor of [admin, fixture.researcher, fixture.teacher]) {
    await expect(startAttempt(db, env, actor, enrollment, "PRE")).rejects.toMatchObject({ status: 403 });
    await expect(startLearning(db, env, actor, enrollment)).rejects.toMatchObject({ status: 403 });
  }
  // Student still has to respect its own schedule; Admin cannot bypass protocol/time.
  await expect(startAttempt(db, env, fixture.student, enrollment, "PRE")).rejects.toMatchObject({ code: "ASSESSMENT_BLOCKED" });
  await expect(activityCatalog(db, { ...env, APP_MODE: "RESEARCH" }, admin)).rejects.toThrow();
});

it("allows Admin and Researcher material jobs and retrieval, retaining retry ownership and actor enablement", async () => {
  const provider = { describe: async (model: string) => ({ model, digest: "a".repeat(64), dimensions: 3 }), embed: async (texts: string[]) => texts.map(() => [1, 0, 0]) };
  for (const actor of [admin, fixture.researcher]) {
    const freshRun = randomUUID();
    await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,$2,false)", [freshRun, `synthetic-${freshRun}`]);
    const handler = managementHttp(db, env, origin, async () => actor);
    const response = await handler(request("/api/research/materials?resource=jobs", "POST", { action: "bind", commandId: randomUUID(), runId: freshRun, indexId: fixture.index }));
    expect(response.status).toBe(202);
    const { data } = await response.json();
    await processMaterialJob(db, env, provider);
    expect((await db.pool.query("SELECT status FROM material_jobs WHERE id=$1", [data.jobId])).rows[0].status).toBe("SUCCEEDED");
    const result = await searchMaterials(db, env, actor, { runId: freshRun, concept: "HYDROSTATIC", stage: "REFLECTION", query: "Synthetic evidence" }, provider);
    expect(["FOUND", "NO_MATCH"]).toContain(result.status);
  }
  const id = randomUUID();
  await db.pool.query("INSERT INTO material_jobs(id,actor_id,command_id,request_hash,kind,payload,status) VALUES($1,$2,$3,'synthetic','BIND',$4,'FAILED')", [id, admin.id, randomUUID(), JSON.stringify({ runId, indexId: fixture.index })]);
  const foreignRetry = await managementHttp(db, env, origin, async () => fixture.researcher)(request("/api/research/materials?resource=jobs", "POST", { action: "retry", jobId: id }));
  expect(foreignRetry.status).toBe(404);
  await db.pool.query("UPDATE material_jobs SET status='QUEUED' WHERE id=$1", [id]);
  await db.pool.query("UPDATE accounts SET enabled=false WHERE id=$1", [admin.id]);
  await processMaterialJob(db, env, provider);
  expect((await db.pool.query("SELECT error_code FROM material_jobs WHERE id=$1", [id])).rows[0].error_code).toBe("ACTOR_DISABLED");
  expect(await identify(new Headers({ cookie: adminCookie }))).toBeNull();
  await db.pool.query("UPDATE accounts SET enabled=true WHERE id=$1", [admin.id]);
});

it("runs Admin upload, review, publication and indexing through the shared pipeline", async () => {
  const handler = managementHttp(db, env, origin, identify);
  const uploaded = await handler(new Request(`${origin}/api/research/materials?resource=upload`, {
    method: "POST", headers: { origin, cookie: adminCookie, "Content-Type": "application/pdf", "Idempotency-Key": randomUUID(),
      "X-Material-Metadata": JSON.stringify({ code: "synthetic-admin-material", version: 1, title: "SYNTHETIC ONLY", purpose: "MATERIAL" }) },
    body: syntheticPdf(["SYNTHETIC ONLY river software fixture without scientific claims."]),
  }));
  expect(uploaded.status).toBe(202);
  const draftId = (await uploaded.json()).data.draftId;
  await processMaterialJob(db, env);
  const edited = await handler(request("/api/research/materials?resource=drafts", "PATCH", {
    id: draftId, revision: 0, pageMap: [{ page: 1, concept: "HYDROSTATIC", stages: ["ANALYSIS"] }],
    review: { expertEvidence: ["SYNTHETIC TEST APPROVAL"], reviewedPages: [1], formulasChecked: true,
      extractionMatchesSource: true, noAssessmentKeys: true, approvedForStudentMaterial: true },
  }));
  expect(edited.status).toBe(200);
  const queued = await handler(request("/api/research/materials?resource=jobs", "POST", { action: "publish", commandId: randomUUID(), draftId, revision: 1 }));
  expect(queued.status).toBe(202);
  const publishJob = (await queued.json()).data.jobId;
  await processMaterialJob(db, env);
  const job = (await db.pool.query("SELECT status,result FROM material_jobs WHERE id=$1", [publishJob])).rows[0];
  expect(job.status).toBe("SUCCEEDED");
  const documentId = job.result.documentId;
  expect((await db.pool.query("SELECT imported_by FROM material_documents WHERE id=$1", [documentId])).rows[0].imported_by).toBe(`admin:${admin.id}:draft:${draftId}`);
  // Recover a completed publication without changing the actor marker or duplicating it.
  await db.pool.query("UPDATE material_jobs SET status='RUNNING',result=NULL WHERE id=$1", [publishJob]);
  await processMaterialJob(db, env);
  expect((await db.pool.query("SELECT status FROM material_jobs WHERE id=$1", [publishJob])).rows[0].status).toBe("SUCCEEDED");
  const indexed = await handler(request("/api/research/materials?resource=jobs", "POST", { action: "index", commandId: randomUUID(), documentIds: [documentId], model: "synthetic" }));
  expect(indexed.status).toBe(202);
  const indexJob = (await indexed.json()).data.jobId;
  await processMaterialJob(db, env, { describe: async model => ({ model, digest: "c".repeat(64), dimensions: 3 }), embed: async texts => texts.map(() => [1, 0, 0]) });
  expect((await db.pool.query("SELECT status FROM material_jobs WHERE id=$1", [indexJob])).rows[0].status).toBe("SUCCEEDED");
  for (const resource of ["documents", "drafts", "jobs", "indexes", "runs", `pdf&id=${documentId}`])
    expect((await handler(request(`/api/research/materials?resource=${resource}`))).status).toBe(200);
});


it("connects bootstrap login, Admin registration, class schedule, student PRE/learning/POST and consistent staff results", async () => {
  // Uses the Admin session bootstrapped and authenticated earlier in this suite.
  const accounts = accountsHttp(db, origin, identify);
  async function data(response: Response) {
    expect(response.status).toBe(200);
    return (await response.json()).data;
  }
  async function login(username: string) {
    const response = await authHandler(request("/api/auth/sign-in/username", "POST", { username, password }, ""));
    expect(response.status).toBe(200);
    return response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  }
  const teacher = await data(await accounts(request("/api/admin/accounts", "POST", {
    role: "TEACHER", name: "Synthetic integration teacher", username: "s6-flow-teacher", password,
  })));
  const cl = await data(await classesHttp(db, origin, identify)(request("/api/class-management", "POST", {
    name: "Synthetic integrated class", teacherAccountId: teacher.id, researchRunId: runId,
  })));
  const registered = await data(await accounts(request("/api/admin/accounts", "POST", {
    role: "STUDENT", name: "Synthetic integration student", username: "s6-flow-student", password, classId: cl.id,
  })));
  expect((await identify(new Headers({ cookie: adminCookie })))?.id).toBe(admin.id);
  const teacherCookie = await login("s6-flow-teacher"), studentCookie = await login("s6-flow-student");
  const member = (await db.pool.query("SELECT id FROM enrollments WHERE account_id=$1 AND class_id=$2", [registered.id, cl.id])).rows[0].id;
  const times = {
    pre: { opensAt: "2035-01-01T08:00:00+07:00", closesAt: "2035-01-01T09:00:00+07:00", durationMinutes: 45 },
    meetings: [{ opensAt: "2035-01-01T09:00:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }],
    post: { opensAt: "2035-01-01T10:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00", durationMinutes: 45 },
  };
  await data(await activitiesHttp(db, env, origin, identify)(request("/api/activities", "POST", {
    requestId: randomUUID(), targetRunId: runId, name: (await currentResearchSchedule(db, env, admin))!.code,
    classIds: [cl.id], expectedRevisions: { [cl.id]: 0 }, learningSourceRunId: fixture.old.runId,
    preInstrumentId: fixture.pre, postInstrumentId: fixture.post, materialIndexId: fixture.index,
    allowOwnerDraft: true, copyDialogue: true, copyFollowup: false, ...times,
  })));
  const assess = assessmentHttp(db, env, origin, identify), learn = learningHttp(db, env, origin, identify);
  expect((await assess(request("/api/assessments", "POST", { enrollmentId: member, phase: "PRE" }, studentCookie))).status).toBe(409);
  for (const cookie of [studentCookie, teacherCookie])
    expect((await accounts(request("/api/admin/accounts", "GET", undefined, cookie))).status).toBe(403);
  // Advance only the domain test clock (authentication uses real time); never alter stored schedules, pins,
  // triggers or production time. Real-time boundary/race tests live in class-schedules.
  let time = "2035-01-01T08:01:00+07:00";
  const originalConnect = db.pool.connect;
  const connect = originalConnect.bind(db.pool);
  Object.defineProperty(db.pool, "connect", { configurable: true, value: (callback?: Parameters<typeof db.pool.connect>[0]) => {
    if (callback) return connect(callback);
    return (async () => {
      const client = await connect();
      return new Proxy(client, { get(target, property) {
        if (property === "query") return (sql: string, values?: unknown[]) => target.query(
          typeof sql === "string" && !sql.includes("auth_session") ? sql.replaceAll("clock_timestamp()", `TIMESTAMPTZ '${time}'`) : sql, values);
        const value = Reflect.get(target, property);
        return typeof value === "function" ? value.bind(target) : value;
      }});
    })();
  }});
  async function complete(phase: "PRE" | "POST") {
    let attempt: AttemptView = await data(await assess(request("/api/assessments", "POST", { enrollmentId: member, phase }, studentCookie)));
    for (let i = 0; i < attempt.items.length; i++) {
      if (i) attempt = await data(await assess(request(`/api/assessments?id=${attempt.id}`, "PATCH", { action: "navigate", index: i, revision: attempt.revision }, studentCookie)));
      attempt = await data(await assess(request(`/api/assessments?id=${attempt.id}`, "PATCH", {
        action: "save", revision: attempt.revision, itemId: attempt.items[i].id, response: { answer: "b", reason: "s", confident: true },
      }, studentCookie)));
    }
    const final: AttemptView = await data(await assess(request(`/api/assessments?id=${attempt.id}`, "PATCH", { action: "submit", revision: attempt.revision }, studentCookie)));
    expect(final.status).toBe("SUBMITTED");
    return final.id;
  }
  try {
    const pre = await complete("PRE");
    time = "2035-01-01T09:01:00+07:00";
    const session = await data(await learn(request("/api/learning", "POST", { enrollmentId: member }, studentCookie)));
    await data(await learn(request(`/api/learning?id=${session.id}`, "PATCH", {
      action: "save", commandId: randomUUID(), revision: session.revision, questionId: session.questionId,
      evidence: { opinion: "Synthetic observation", reason: "Synthetic evidence" },
    }, studentCookie)));
    const release = posttestHttp(db, env, origin, identify, "schedule");
    await data(await release(request("/api/posttest-schedules", "POST", { classId: cl.id, opensAt: times.post.opensAt, closesAt: times.post.closesAt }, teacherCookie)));
    time = "2035-01-01T10:01:00+07:00";
    const post = await complete("POST");
    const teacherIdentity = (await identify(new Headers({ cookie: teacherCookie })))!;
    const reports = await Promise.all([admin, fixture.researcher, teacherIdentity].map(actor => readMonitoring(db, actor, cl.id)));
    for (const report of reports) {
      expect(report.participants[0].tests.map(t => t.id).sort()).toEqual([pre, post].sort());
      expect(report.participants[0].learning?.id).toBe(session.id);
      expect(report.participants[0].tests.every(t => t.status === "SUBMITTED")).toBe(true);
      expect(report.participants[0].tests).toEqual(reports[0].participants[0].tests);
    }
    const monitor = monitoringHttp(db, origin, identify);
    for (const kind of ["tests", "summary", "audit"])
      expect((await monitor(request(`/api/monitoring?classId=${cl.id}&kind=${kind}`, "GET", undefined, teacherCookie))).status).toBe(200);
    expect((await monitor(request(`/api/monitoring?classId=${classroom}`, "GET", undefined, teacherCookie))).status).toBe(404);
    expect((await accounts(request("/api/admin/accounts", "POST", { role: "STUDENT", name: "Too late", username: "s6-too-late", password, classId: cl.id }))).status).toBe(409);
  } finally { Object.defineProperty(db.pool, "connect", { configurable: true, value: originalConnect }); }
});
