import { seedLegacySchedules } from "./legacy-schedules";
// Synthetic data exclusively for disposable flubot_test_* databases.
// Non-fixture flags exercise the production configuration path, not research content.
import { randomUUID, randomBytes } from "node:crypto";
import type { Database } from "../../src/server/db/connection";
import type { Environment } from "../../src/config/env";
import { provisionAccount } from "../../src/server/auth/provision";
import { provisionDevelopmentClass } from "../../src/server/learning/development";
import { importInstrument, configureAssessment } from "../../src/server/assessment/admin";
import { configureLearning } from "../../src/server/learning/admin";
import { configureDialogue } from "../../src/server/dialogue/admin";
import { assessmentFixture } from "../../fixtures/development/assessment";
import { learningFixture } from "../../fixtures/development/learning";
import { RESEARCH_PROTOCOL } from "../../src/server/research/protocol";
import { concepts } from "../../src/features/assessment/contracts";

export async function seedActivities(db: Database, env: Environment) {
  if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Disposable test database required");
  const auth = { AUTH_BASE_URL: "http://localhost:3112", AUTH_SECRET: "synthetic-activity-browser-secret-32-characters" };
  const password = process.env.TEST_BROWSER_PASSWORD ?? randomBytes(24).toString("hex");
  const researcher = await provisionAccount(db, env, auth, { username: "activity-researcher", role: "RESEARCHER", fixture: false, password });
  const teacher = await provisionAccount(db, env, auth, { username: "activity-teacher", role: "TEACHER", fixture: false, password });
  const old = await provisionDevelopmentClass(db, env, { runCode: "Kegiatan sumber kedaluwarsa", classCode: "Kelas sumber", teacherAccountId: teacher.id, fixture: false, protocolVersion: RESEARCH_PROTOCOL });
  const student = await provisionAccount(db, env, auth, { username: "activity-student", role: "STUDENT", fixture: false, password, classId: old.classId, group: "EXPERIMENTAL" });
  const form = (phase: "PRE" | "POST") => {
    const p = assessmentFixture();
    return { ...p, code: `activity_${phase}`, fixture: false,
      form: { pairId: "activity_test_pair", phase, sourceDocument: "SYNTHETIC TEST ONLY", sourceChecksum: "a".repeat(64), sourcePages: [1], consecutiveGroups: [[p.items[7].id, p.items[8].id]] },
      items: p.items.map((i, n) => ({ ...i, sourceNumber: n + 1, prompt: `${phase} SYNTHETIC ${n + 1}` })) };
  };
  const pre = await importInstrument(db, env, form("PRE")), post = await importInstrument(db, env, form("POST"));
  const windows = { pre: { opensAt: "2020-01-01T08:00:00+07:00", closesAt: "2020-01-01T09:00:00+07:00" }, learning: { opensAt: "2020-01-01T09:00:00+07:00", closesAt: "2020-01-01T10:00:00+07:00" }, post: { opensAt: "2020-01-01T10:00:00+07:00", closesAt: "2020-01-01T11:00:00+07:00" } };
  for (const [phase, id, w] of [["PRE", pre, windows.pre], ["POST", post, windows.post]] as const) await configureAssessment(db, env, { runId: old.runId, phase, instrumentId: id, allowOwnerDraft: true, durationSeconds: 2700, ...w });
  const pack = { ...learningFixture(), fixture: false, version: "activity-test-v1", evaluator: "UNAVAILABLE" as const, reviewReference: "SYNTHETIC TEST ONLY", prompts: Object.fromEntries(concepts.flatMap(c => ["ORIENTATION", "REFLECTION"].map(s => [`${c}:shared:${s}:0`, "SYNTHETIC TEST: catat bukti dan alasan."]))) };
  await configureLearning(db, env, { runId: old.runId, package: pack, ...windows.learning, meetingWindows: [windows.learning] });
  const index = randomUUID(), document = randomUUID(), quote = "SYNTHETIC TEST ONLY: sumber pengujian alur konfigurasi.";
  await db.pool.query(`INSERT INTO material_documents(id,code,version,title,checksum,fixture,purpose,status,metadata,pages,review,imported_by,published_at)
    VALUES($1,'activity-test',1,'SYNTHETIC TEST','test',false,'MATERIAL','PUBLISHED','{}','[]','{}','TEST',now())`, [document]);
  await db.pool.query("INSERT INTO material_indexes(id,code,version,model,digest,dimensions,fixture,manifest) VALUES($1,'activity-test',1,'synthetic','test',3,false,$2)", [index, JSON.stringify({ documentIds: [document] })]);
  const units = [];
  for (const [ordinal, concept] of concepts.entries()) {
    const chunk = randomUUID();
    await db.pool.query("INSERT INTO material_chunks(id,index_id,document_id,page,ordinal,content,concept,stages,embedding) VALUES($1,$2,$3,1,$4,$5,$6,'[\"REFLECTION\"]','[1,0,0]')", [chunk, index, document, ordinal, quote, concept]);
    units.push({ id: `test-${concept}`, questionId: `${concept}:shared:REFLECTION:0`, stage: "REFLECTION", text: "Bukti apa yang kamu amati?", support: [{ sourceId: chunk, quote }], fallback: true });
  }
  await db.pool.query("INSERT INTO run_material_indexes(run_id,index_id) VALUES($1,$2)", [old.runId, index]);
  await configureDialogue(db, env, { runId: old.runId, indexId: index, fixture: false, version: "activity-test-v1", rubricVersion: pack.version,
    model: "synthetic", digest: "b".repeat(64), reviewedBy: "TEST ONLY", expertEvidence: ["SYNTHETIC ONLY"], responseLanguage: "id", sourceAlignmentReviewed: true, claimsAndQuestionsApproved: true, units });
  const content = { runId: old.runId, instrumentId: post, version: "synthetic", fixture: false, validation: { expertApproval: "SYNTHETIC ONLY", approvedAt: "2020-01-01T00:00:00Z", evidenceReference: "TEST ONLY" }, discussions: [], reinforcement: [], alternatives: [] };
  await db.pool.query("INSERT INTO posttest_packages(run_id,instrument_id,version,payload,checksum) VALUES($1,$2,'synthetic',$3,'test')", [old.runId, post, JSON.stringify(content)]);
  const enrollment = (await db.pool.query("SELECT id FROM enrollments WHERE account_id=$1", [student.id])).rows[0].id;
  await db.pool.query(`INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,started_at,deadline,status,results,finalized_at)
    VALUES($1,'PRE',$2,$3,'2020-01-01T01:00:00Z','2020-01-01T01:45:00Z','TIMED_OUT','{}','2020-01-01T01:45:00Z')`, [enrollment, pre, JSON.stringify(form("PRE").items.map(i => i.id))]);
  await seedLegacySchedules(db, old.runId);
  const identity = <T extends typeof researcher>(a: T) => ({ ...a, expiresAt: "2099-01-01T00:00:00Z" });
  return { researcher: identity(researcher), teacher: identity(teacher), student: identity(student), old, pre, post, index };
}
