import type { Environment } from "../../config/env";
import type { Database } from "./connection";

export async function verifyDatabase(
  database: Database,
  env: Environment,
): Promise<void> {
  const result = await database.pool.query<{ mode: string; ready: boolean }>(`
    SELECT mode, (
      EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
        JOIN pg_namespace n ON n.oid=t.typnamespace
        WHERE n.nspname='public' AND t.typname='account_role' AND e.enumlabel='ADMIN') AND
      to_regclass('public.accounts') IS NOT NULL AND
      to_regclass('public.provisioning_audits') IS NOT NULL AND
      to_regclass('public.monitoring_notes') IS NOT NULL AND
      to_regclass('public.participant_identities') IS NOT NULL AND
      to_regclass('public.classes') IS NOT NULL AND
      to_regprocedure('public.flubot_membership_locked(uuid)') IS NOT NULL AND
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.classes') AND NOT attisdropped AND attname='name') AND
      to_regclass('public.enrollments') IS NOT NULL AND
      to_regclass('public.research_runs') IS NOT NULL AND
      to_regclass('public.participation_sessions') IS NOT NULL AND
      to_regclass('public.auth_user') IS NOT NULL AND
      to_regclass('public.auth_session') IS NOT NULL AND
      to_regclass('public.auth_credential') IS NOT NULL AND
      to_regclass('public.login_throttle') IS NOT NULL AND
      to_regclass('public.instrument_versions') IS NOT NULL AND
      to_regclass('public.assessment_attempts') IS NOT NULL AND
      to_regclass('public.posttest_releases') IS NOT NULL AND
      to_regclass('public.posttest_packages') IS NOT NULL AND
      to_regclass('public.followup_attempts') IS NOT NULL AND
      to_regclass('public.assessment_configs') IS NOT NULL AND
      to_regclass('public.class_schedules') IS NOT NULL AND
      to_regclass('public.class_assessment_configs') IS NOT NULL AND
      to_regclass('public.class_learning_configs') IS NOT NULL AND
      to_regclass('public.learning_configs') IS NOT NULL AND
      to_regclass('public.learning_sessions') IS NOT NULL AND
      to_regclass('public.learning_events') IS NOT NULL AND
      to_regclass('public.dialogue_configs') IS NOT NULL AND
      to_regclass('public.dialogue_turns') IS NOT NULL AND
      to_regclass('public.material_documents') IS NOT NULL AND
      to_regclass('public.material_drafts') IS NOT NULL AND
      to_regclass('public.material_jobs') IS NOT NULL AND
      to_regclass('public.material_indexes') IS NOT NULL AND
      to_regclass('public.material_chunks') IS NOT NULL AND
      to_regclass('public.run_material_indexes') IS NOT NULL AND
      to_regclass('public.material_search_audits') IS NOT NULL AND
      (SELECT count(*) = 4 FROM pg_attribute WHERE attrelid=to_regclass('public.assessment_attempts') AND NOT attisdropped AND attname IN ('scoring_version','protocol_version','shuffle_seed','option_order')) AND
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.assessment_configs') AND NOT attisdropped AND attname='allow_owner_draft') AND
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.research_runs') AND NOT attisdropped AND attname='protocol_version') AND
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.learning_configs') AND NOT attisdropped AND attname='meeting_windows')
    ) AS ready FROM database_environment WHERE id = 1
  `);
  if (
    result.rows.length !== 1 ||
    result.rows[0].mode !== env.APP_MODE ||
    !result.rows[0].ready
  ) {
    throw new Error("Database is not ready for this environment.");
  }
}
