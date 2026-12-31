import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { beforeAll, afterAll, expect, it } from "vitest";
import { createDatabase } from "../src/server/db/connection";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { seedActivities } from "./support/activity-fixture";
import { currentResearchSchedule, activityCatalog, createActivity, listActivities } from "../src/server/activities/service";
import { activitiesHttp } from "../src/server/activities/http";
import { createClass, addParticipants, classOptions, classDetail } from "../src/server/classes/service";
import { readRunReadiness } from "../src/server/run-readiness/service";
import { schedules } from "../src/server/assessment/schedule";
import { listAssessments, startAttempt } from "../src/server/assessment/service";
import type { CreateActivity } from "../src/features/activities/contracts";
const env = parseEnvironment(process.env); requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Fresh test database required");
const db = createDatabase(env);
let fixture: Awaited<ReturnType<typeof seedActivities>>;
let created: { id: string; name: string };
function input(overrides: Partial<CreateActivity> = {}): CreateActivity {
  return { requestId: randomUUID(), name: `Kegiatan baru ${randomUUID().slice(0,8)}`, learningSourceRunId: fixture.old.runId,
    preInstrumentId: fixture.pre, postInstrumentId: fixture.post, materialIndexId: fixture.index,
    allowOwnerDraft: true, copyDialogue: true, copyFollowup: true,
    pre: { opensAt: "2035-01-01T08:00:00+07:00", closesAt: "2035-01-01T09:00:00+07:00", durationMinutes: 45 },
    meetings: [{ opensAt: "2035-01-01T09:00:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }],
    post: { opensAt: "2035-01-01T10:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00", durationMinutes: 45 }, ...overrides };
}
beforeAll(async () => {
  expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], { env: process.env, stdio: "pipe" });
  fixture = await seedActivities(db, env);
});
afterAll(async () => { await db.pool.end(); });
it("exposes safe catalogs and marks expired activities without hiding their configuration templates", async () => {
  const catalog = await activityCatalog(db, env, fixture.researcher);
  expect(catalog.templates[0].id).toBe(fixture.old.runId);
  expect(catalog.instruments).toHaveLength(2);
  expect(JSON.stringify(catalog)).not.toMatch(/\"key\"|\"password\"|\"payload\"|\"units\"/);
  expect((await listActivities(db, env, fixture.researcher)).activities[0].state).toBe("EXPIRED");
  expect((await classOptions(db, fixture.researcher)).runs.find(r => r.id === fixture.old.runId)?.expired).toBe(true);
  await expect(createClass(db, fixture.researcher, { name: "Expired class", researchRunId: fixture.old.runId, teacherAccountId: fixture.teacher.id })).rejects.toMatchObject({ code: "ACTIVITY_EXPIRED" });
});
it("prepares classes and participants first, then saves a single research schedule without changing history", async () => {
  const before = (await db.pool.query("SELECT to_jsonb(a) AS data FROM assessment_attempts a ORDER BY id")).rows;
  const oldSchedules = (await db.pool.query("SELECT * FROM assessment_configs WHERE run_id=$1 ORDER BY phase", [fixture.old.runId])).rows;
  expect(await currentResearchSchedule(db, env, fixture.researcher)).toBeNull();
  // An invalid teacher must not leave a research period behind.
  await expect(createClass(db, fixture.researcher, { name: "Invalid", teacherAccountId: randomUUID() })).rejects.toMatchObject({ code: "CLASS_ASSIGNMENT_INVALID" });
  expect(await currentResearchSchedule(db, env, fixture.researcher)).toBeNull();
  const classes = await Promise.all(["Simple A", "Simple B"].map(name => createClass(db, fixture.researcher, { name, teacherAccountId: fixture.teacher.id })));
  const current = (await currentResearchSchedule(db, env, fixture.researcher))!;
  expect(current.scheduled).toBe(false);
  expect(current.pre).toBeNull();
  expect((await db.pool.query("SELECT * FROM classes WHERE research_run_id=$1", [current.id])).rows).toHaveLength(2);
  await addParticipants(db, fixture.researcher, classes[0].id, { accountIds: [fixture.student.id], group: "EXPERIMENTAL" });
  await expect(addParticipants(db, fixture.researcher, classes[1].id, { accountIds: [fixture.student.id], group: "CONTROL" })).rejects.toMatchObject({ code: "CLASS_GROUP_INVALID" });
  const value = input({ targetRunId: current.id, classIds: [classes[0].id], expectedRevisions: { [classes[0].id]: 0 }, name: current.code });
  await expect(createActivity(db, env, fixture.researcher, { ...value, allowOwnerDraft: false })).rejects.toMatchObject({ code: "ACTIVITY_CONTENT_INVALID" });
  expect((await currentResearchSchedule(db, env, fixture.researcher))?.scheduled).toBe(false);
  const saved = await Promise.all([createActivity(db, env, fixture.researcher, value), createActivity(db, env, fixture.researcher, value)]);
  expect(saved[0].id).toBe(current.id);
  expect(saved[1]).toEqual(saved[0]);
  expect((await currentResearchSchedule(db, env, fixture.researcher))?.scheduled).toBe(true);
  expect((await classDetail(db, fixture.teacher, classes[0].id)).participants).toBe(1);
  await expect(createActivity(db, env, fixture.researcher, { ...value, requestId: randomUUID() })).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
  await expect(currentResearchSchedule(db, env, fixture.teacher)).rejects.toMatchObject({ status: 403 });
  expect((await db.pool.query("SELECT to_jsonb(a) AS data FROM assessment_attempts a ORDER BY id")).rows).toEqual(before);
  expect((await db.pool.query("SELECT * FROM assessment_configs WHERE run_id=$1 ORDER BY phase", [fixture.old.runId])).rows).toEqual(oldSchedules);
  expect((await db.pool.query("SELECT payload->>'runId' AS run FROM dialogue_configs WHERE run_id=$1", [current.id])).rows[0].run).toBe(current.id);
});
it("creates new immutable configuration atomically, rebinds copies, and preserves old accounts and history", async () => {
  const before = (await db.pool.query("SELECT to_jsonb(a) AS data FROM assessment_attempts a ORDER BY id")).rows;
  const credentials = (await db.pool.query("SELECT to_jsonb(a) AS data FROM auth_credential a ORDER BY id")).rows;
  const oldSchedules = (await db.pool.query("SELECT * FROM assessment_configs WHERE run_id=$1 ORDER BY phase", [fixture.old.runId])).rows;
  const v = input({ name: "Kegiatan baru untuk browser" });
  const results = await Promise.all([createActivity(db, env, fixture.researcher, v), createActivity(db, env, fixture.researcher, v)]);
  created = results[0]; expect(results[1]).toEqual(created);
  expect((await db.pool.query("SELECT * FROM provisioning_audits WHERE subject_id=$1 AND action='ACTIVITY_CREATED'", [created.id])).rows).toHaveLength(1);
  expect((await db.pool.query("SELECT * FROM classes WHERE research_run_id=$1", [created.id])).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT * FROM enrollments WHERE research_run_id=$1", [created.id])).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT * FROM posttest_releases")).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT payload->>'runId' AS run FROM dialogue_configs WHERE run_id=$1", [created.id])).rows[0].run).toBe(created.id);
  expect((await db.pool.query("SELECT payload->>'runId' AS run FROM posttest_packages WHERE run_id=$1", [created.id])).rows[0].run).toBe(created.id);
  expect((await db.pool.query("SELECT to_jsonb(a) AS data FROM assessment_attempts a ORDER BY id")).rows).toEqual(before);
  expect((await db.pool.query("SELECT to_jsonb(a) AS data FROM auth_credential a ORDER BY id")).rows).toEqual(credentials);
  expect((await db.pool.query("SELECT * FROM assessment_configs WHERE run_id=$1 ORDER BY phase", [fixture.old.runId])).rows).toEqual(oldSchedules);
  const report = (await readRunReadiness(db, env, fixture.researcher)).reports.find(r => r.id === created.id)!;
  expect(report.capabilities).toMatchObject({ assessment: false, learning: false, dialogue: true, research: false });
  await expect(createActivity(db, env, fixture.researcher, { ...v, name: "Changed retry" })).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
});
it("supports manual selection without copying optional chat or followup content", async () => {
  const result = await createActivity(db, env, fixture.researcher, input({ copyDialogue: false, copyFollowup: false }));
  expect((await db.pool.query("SELECT * FROM dialogue_configs WHERE run_id=$1", [result.id])).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT * FROM posttest_packages WHERE run_id=$1", [result.id])).rows).toHaveLength(0);
});
it("rejects invalid schedules and mismatched content without leaving partial activities", async () => {
  const bad = [
    input({ pre: { opensAt: "2020-01-01T08:00:00+07:00", closesAt: "2020-01-01T09:00:00+07:00", durationMinutes: 45 } }),
    input({ pre: { ...input().pre, durationMinutes: 30 } }),
    input({ meetings: [{ opensAt: "2035-01-01T08:30:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }] }),
    input({ meetings: [{ opensAt: "2035-01-01T09:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00" }], post: { ...input().post, opensAt: "2035-01-01T12:00:00+07:00", closesAt: "2035-01-01T13:00:00+07:00" } }),
    input({ allowOwnerDraft: false }), input({ materialIndexId: randomUUID() }), input({ preInstrumentId: fixture.post }),
  ];
  for (const v of bad) {
    await expect(createActivity(db, env, fixture.researcher, v)).rejects.toBeDefined();
    expect((await db.pool.query("SELECT id FROM research_runs WHERE id=$1", [v.requestId])).rows).toHaveLength(0);
  }
  await expect(createActivity(db, env, fixture.researcher, input({ name: created.name }))).rejects.toMatchObject({ code: "ACTIVITY_NAME_CONFLICT" });
});
it("checks researcher authority and origin for direct API calls", async () => {
  for (const [actor, status] of [[null, 401], [fixture.teacher, 403], [fixture.student, 403]] as const) {
    for (const method of ["GET", "POST"]) {
      const response = await activitiesHttp(db, env, "http://localhost", async () => actor)(new Request("http://localhost/api/activities", { method, headers: { origin: "http://localhost", "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(input()) } : {}) }));
      expect(response.status).toBe(status);
    }
  }
  const response = await activitiesHttp(db, env, "http://localhost", async () => fixture.researcher)(new Request("http://localhost/api/activities", { method: "POST", headers: { origin: "https://other.invalid", "content-type": "application/json" }, body: JSON.stringify(input()) }));
  expect(response.status).toBe(403);
});
it("connects the new activity to class, teacher and existing student while preserving server test gates", async () => {
  const classroom = await createClass(db, fixture.researcher, { name: "Kelas kegiatan baru", researchRunId: created.id, teacherAccountId: fixture.teacher.id });
  await addParticipants(db, fixture.researcher, classroom.id, { accountIds: [fixture.student.id], group: "EXPERIMENTAL" });
  expect((await classDetail(db, fixture.teacher, classroom.id)).participants).toBe(1);
  await expect(classDetail(db, { ...fixture.teacher, id: randomUUID() }, classroom.id)).rejects.toMatchObject({ status: 404 });
  await createActivity(db, env, fixture.researcher, input({ targetRunId: created.id, name: created.name, classIds: [classroom.id], expectedRevisions: { [classroom.id]: 0 } }));
  const options = await schedules(db, env, fixture.teacher);
  expect(Array.isArray(options) && options.find(c => c.classId === classroom.id)?.configurationReady).toBe(true);
  await schedules(db, env, fixture.teacher, { classId: classroom.id, opensAt: input().post.opensAt, closesAt: input().post.closesAt });
  await expect(schedules(db, env, { ...fixture.teacher, id: randomUUID() }, { classId: classroom.id, opensAt: input().post.opensAt, closesAt: input().post.closesAt })).rejects.toMatchObject({ status: 404 });
  const entries = await listAssessments(db, env, fixture.student);
  const pre = entries.find(e => e.runCode === created.name && e.phase === "PRE")!;
  const post = entries.find(e => e.runCode === created.name && e.phase === "POST")!;
  expect(pre.reason).toBe("Pretest belum dibuka.");
  expect(post.reason).toBe("Selesaikan pretest terlebih dahulu.");
  await expect(startAttempt(db, env, fixture.student, pre.enrollmentId, "PRE")).rejects.toMatchObject({ code: "ASSESSMENT_BLOCKED" });
  await expect(startAttempt(db, env, fixture.student, post.enrollmentId, "POST")).rejects.toMatchObject({ code: "ASSESSMENT_BLOCKED" });
});
it("rolls back all new configuration if copied dialogue does not match the selected material index", async () => {
  const otherIndex = randomUUID();
  await db.pool.query("INSERT INTO material_indexes(id,code,version,model,digest,dimensions,fixture,manifest) SELECT $1,'activity-other',1,model,digest,dimensions,fixture,manifest FROM material_indexes WHERE id=$2", [otherIndex, fixture.index]);
  await db.pool.query("INSERT INTO material_chunks(index_id,document_id,page,ordinal,content,concept,stages,embedding) SELECT $1,document_id,page,ordinal,content,concept,stages,embedding FROM material_chunks WHERE index_id=$2", [otherIndex, fixture.index]);
  const v = input({ materialIndexId: otherIndex });
  await expect(createActivity(db, env, fixture.researcher, v)).rejects.toMatchObject({ code: "ACTIVITY_CONTENT_INVALID" });
  for (const table of ["assessment_configs", "learning_configs", "run_material_indexes", "dialogue_configs"]) {
    expect((await db.pool.query(`SELECT * FROM ${table} WHERE run_id=$1`, [v.requestId])).rows).toHaveLength(0);
  }
  expect((await db.pool.query("SELECT * FROM research_runs WHERE id=$1", [v.requestId])).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT * FROM provisioning_audits WHERE subject_id=$1", [v.requestId])).rows).toHaveLength(0);
});
