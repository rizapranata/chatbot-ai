// A research period is internal bookkeeping; researchers prepare classes first.
// Retain older periods and select the latest unfinished Fluida research period.
export const currentResearchSql = `SELECT r.id,r.code,
  EXISTS(SELECT 1 FROM assessment_configs cfg WHERE cfg.run_id=r.id) AS scheduled
  FROM research_runs r WHERE NOT r.is_fixture AND r.status='DRAFT'
  AND r.protocol_version='confirmation-2026-12-15'
  AND (EXISTS(SELECT 1 FROM classes c WHERE c.research_run_id=r.id)
    OR EXISTS(SELECT 1 FROM provisioning_audits a WHERE a.subject_id=r.id AND a.action='RESEARCH_PREPARED'))
  AND NOT EXISTS(SELECT 1 FROM assessment_configs cfg WHERE cfg.run_id=r.id AND cfg.phase='POST' AND cfg.closes_at<=clock_timestamp())
  ORDER BY r.created_at DESC,r.id DESC LIMIT 1`;
