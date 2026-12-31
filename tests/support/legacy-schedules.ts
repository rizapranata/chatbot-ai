import type { Database } from "../../src/server/db/connection";

/** Explicit historical schedule seeding for old consumer tests only.
 * Production configuration deliberately does NOT assign class schedules.
 * These tests exercise legacy overlapping/partial/already-open windows, which
 * cannot be created through the new scheduling API. The real migration and
 * scheduling guards are tested without this helper in class-schedules tests.
 */
export async function seedLegacySchedules(db: Database, runId: string) {
  const c = await db.pool.connect();
  try {
    const target = (await c.query("SELECT current_database() AS name")).rows[0].name;
    if (!/^flubot_test_/.test(target)) throw Error("Disposable test database required");
    // activity-fixture also runs on the old schema in migration verification.
    if (!(await c.query("SELECT to_regclass('public.class_schedules') AS name")).rows[0].name) return;
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(872110)");
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    // Transactional DDL takes an exclusive table lock; rollback restores guard.
    await c.query("ALTER TABLE class_schedules DISABLE TRIGGER class_schedule_guard");
    await c.query(`INSERT INTO class_schedules(class_id,run_id,pre_opens,pre_closes,learning_opens,learning_closes,meeting_windows,post_opens,post_closes,legacy)
      SELECT c.id,c.research_run_id,p.opens_at,p.closes_at,l.opens_at,l.closes_at,l.meeting_windows,q.opens_at,q.closes_at,true
      FROM classes c LEFT JOIN assessment_configs p ON p.run_id=c.research_run_id AND p.phase='PRE'
      LEFT JOIN assessment_configs q ON q.run_id=c.research_run_id AND q.phase='POST'
      LEFT JOIN learning_configs l ON l.run_id=c.research_run_id WHERE c.research_run_id=$1
      ON CONFLICT(class_id) DO UPDATE SET pre_opens=EXCLUDED.pre_opens,pre_closes=EXCLUDED.pre_closes,
      learning_opens=EXCLUDED.learning_opens,learning_closes=EXCLUDED.learning_closes,
      meeting_windows=EXCLUDED.meeting_windows,post_opens=EXCLUDED.post_opens,post_closes=EXCLUDED.post_closes`, [runId]);
    await c.query("ALTER TABLE class_schedules ENABLE TRIGGER class_schedule_guard");
    await c.query("COMMIT");
  } catch (error) {
    await c.query("ROLLBACK");
    throw error;
  } finally { c.release(); }
}
