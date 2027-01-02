import { canManageResearch } from "../../features/auth/capabilities";
import { assertConfiguration, configurationState } from "../run-readiness/core";
import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { mode, transaction } from "./service";
export const releaseSchema = z
  .object({
    classId: z.uuid(),
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine((v) => Date.parse(v.closesAt) > Date.parse(v.opensAt));

export async function schedules(
  db: Database,
  env: Environment,
  identity: Identity | null,
  input?: unknown,
) {
  const actor = requireIdentity(identity);
  if (actor.role !== "TEACHER" && !canManageResearch(actor.role))
    throw new AppError("FORBIDDEN", 403);
  const parsed = input === undefined ? null : releaseSchema.safeParse(input);
  if (parsed && !parsed.success) throw new AppError("INVALID_INPUT", 400);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    await mode(c, env);
    const rows = await c.query(
      `SELECT r.id AS run_id,r.is_fixture,cl.id,COALESCE(cl.name,cl.code) AS code,r.code AS run_code,cfg.id AS config_id,cfg.opens_at,cfg.closes_at,cfg.duration_seconds,rel.opens_at AS released_opens,rel.closes_at AS released_closes
    FROM classes cl JOIN research_runs r ON r.id=cl.research_run_id
    LEFT JOIN class_assessment_configs cfg ON cfg.run_id=r.id AND cfg.class_id=cl.id AND cfg.phase='POST'
    LEFT JOIN posttest_releases rel ON rel.class_id=cl.id
    WHERE ($1::boolean OR cl.teacher_account_id=$2) AND cl.is_fixture=r.is_fixture ORDER BY cl.created_at DESC,cl.id DESC FOR UPDATE OF cl`,
      [canManageResearch(actor.role), actor.id],
    );
    if (parsed?.success) {
      const v = parsed.data,
        row = rows.rows.find((r) => r.id === v.classId);
      if (!row) throw new AppError("NOT_FOUND", 404);
      await assertConfiguration(c, row.run_id, "assessment", row.id);
      // Re-read after the class lock: the joined statement may have waited on
      // another release transaction and retained its older MVCC snapshot.
      const release = (
        await c.query(
          "SELECT opens_at,closes_at FROM posttest_releases WHERE class_id=$1",
          [v.classId],
        )
      ).rows[0];
      if (release) {
        if (
          release.opens_at.toISOString() ===
            new Date(v.opensAt).toISOString() &&
          release.closes_at.toISOString() === new Date(v.closesAt).toISOString()
        )
          return { released: true };
        throw new AppError("REVISION_CONFLICT", 409);
      }
      const time = (await c.query("SELECT clock_timestamp() AS now")).rows[0]
        .now;
      if (
        !row.config_id || !row.opens_at || !row.closes_at ||
        new Date(v.opensAt) < row.opens_at ||
        new Date(v.closesAt) > row.closes_at ||
        new Date(v.closesAt) <= time
      )
        throw new AppError("ASSESSMENT_BLOCKED", 409);
      await c.query(
        "INSERT INTO posttest_releases(class_id,config_id,actor_id,opens_at,closes_at) VALUES($1,$2,$3,$4,$5)",
        [v.classId, row.config_id, actor.id, v.opensAt, v.closesAt],
      );
      return { released: true };
    }
    for (const r of rows.rows) {
      r.configuration_ready =
        !!r.opens_at && !!r.closes_at && (r.is_fixture || (await configurationState(c, r.run_id, r.id)).assessmentReady);
    }
    return rows.rows.map((r) => ({
      configurationReady: !!r.configuration_ready,
      configurationReason: r.configuration_ready
        ? "Pasangan instrumen dan jadwal siap."
        : "Pasangan PRE/POST atau urutan jadwal belum siap. Periksa Konfigurasi & kesiapan.",
      classId: r.id,
      classCode: r.code,
      runCode: r.run_code,
      opensAt: r.opens_at?.toISOString() ?? null,
      closesAt: r.closes_at?.toISOString() ?? null,
      durationSeconds: r.duration_seconds ?? null,
      releasedOpens: r.released_opens?.toISOString() ?? null,
      releasedCloses: r.released_closes?.toISOString() ?? null,
    }));
  });
}
