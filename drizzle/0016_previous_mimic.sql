CREATE TABLE "class_schedules" (
	"class_id" uuid PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"pre_opens" timestamp with time zone,
	"pre_closes" timestamp with time zone,
	"learning_opens" timestamp with time zone,
	"learning_closes" timestamp with time zone,
	"meeting_windows" jsonb,
	"post_opens" timestamp with time zone,
	"post_closes" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	"legacy" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_schedule_pre_window" CHECK (("class_schedules"."pre_opens" IS NULL AND "class_schedules"."pre_closes" IS NULL) OR ("class_schedules"."pre_opens" IS NOT NULL AND "class_schedules"."pre_closes" IS NOT NULL AND "class_schedules"."pre_closes">"class_schedules"."pre_opens")),
	CONSTRAINT "class_schedule_learning_window" CHECK (("class_schedules"."learning_opens" IS NULL AND "class_schedules"."learning_closes" IS NULL) OR ("class_schedules"."learning_opens" IS NOT NULL AND "class_schedules"."learning_closes" IS NOT NULL AND "class_schedules"."learning_closes">"class_schedules"."learning_opens")),
	CONSTRAINT "class_schedule_post_window" CHECK (("class_schedules"."post_opens" IS NULL AND "class_schedules"."post_closes" IS NULL) OR ("class_schedules"."post_opens" IS NOT NULL AND "class_schedules"."post_closes" IS NOT NULL AND "class_schedules"."post_closes">"class_schedules"."post_opens"))
);
--> statement-breakpoint
ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_updated_by_accounts_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_schedules" ADD CONSTRAINT "class_schedules_class_id_run_id_classes_id_research_run_id_fk" FOREIGN KEY ("class_id","run_id") REFERENCES "public"."classes"("id","research_run_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- One-time copy: never install an inheritance trigger for subsequently created classes.
INSERT INTO class_schedules(class_id,run_id,pre_opens,pre_closes,learning_opens,learning_closes,meeting_windows,post_opens,post_closes,legacy)
SELECT c.id,c.research_run_id,pre.opens_at,pre.closes_at,l.opens_at,l.closes_at,l.meeting_windows,post.opens_at,post.closes_at,true
FROM classes c LEFT JOIN assessment_configs pre ON pre.run_id=c.research_run_id AND pre.phase='PRE'
LEFT JOIN assessment_configs post ON post.run_id=c.research_run_id AND post.phase='POST'
LEFT JOIN learning_configs l ON l.run_id=c.research_run_id
WHERE pre.id IS NOT NULL OR post.id IS NOT NULL OR l.id IS NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM posttest_releases p JOIN classes c ON c.id=p.class_id
 LEFT JOIN class_schedules s ON s.class_id=c.id LEFT JOIN assessment_configs a ON a.id=p.config_id
 WHERE a.run_id IS DISTINCT FROM c.research_run_id OR a.phase<>'POST' OR s.post_opens IS NULL
 OR p.opens_at<s.post_opens OR p.closes_at>s.post_closes) THEN
 RAISE EXCEPTION 'Legacy release is inconsistent; migration requires explicit correction'; END IF;
END $$;
--> statement-breakpoint
-- These views are the only runtime time/configuration joins. No global fallback.
CREATE VIEW class_assessment_configs AS
SELECT s.class_id,a.id,a.run_id,a.phase,a.instrument_id,a.duration_seconds,a.allow_owner_draft,
 CASE WHEN a.phase='PRE' THEN s.pre_opens ELSE s.post_opens END AS opens_at,
 CASE WHEN a.phase='PRE' THEN s.pre_closes ELSE s.post_closes END AS closes_at
FROM class_schedules s JOIN assessment_configs a ON a.run_id=s.run_id;
--> statement-breakpoint
CREATE VIEW class_learning_configs AS
SELECT s.class_id,l.id,l.run_id,l.fixture,l.payload,s.learning_opens AS opens_at,s.learning_closes AS closes_at,s.meeting_windows
FROM class_schedules s JOIN learning_configs l ON l.run_id=s.run_id;
--> statement-breakpoint
DROP TRIGGER membership_latch ON assessment_configs;
--> statement-breakpoint
DROP TRIGGER membership_latch ON learning_configs;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION flubot_membership_locked(target uuid) RETURNS boolean LANGUAGE sql VOLATILE AS $$
 SELECT COALESCE((SELECT c.membership_locked OR
 EXISTS(SELECT 1 FROM class_schedules s WHERE s.class_id=c.id AND LEAST(s.pre_opens,s.learning_opens,s.post_opens)<=clock_timestamp()) OR
 EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id=c.id AND (
 EXISTS(SELECT 1 FROM assessment_attempts WHERE enrollment_id=e.id) OR
 EXISTS(SELECT 1 FROM learning_sessions WHERE enrollment_id=e.id) OR
 EXISTS(SELECT 1 FROM participation_sessions WHERE enrollment_id=e.id)))
 FROM classes c WHERE c.id=target),true)
$$;
--> statement-breakpoint
CREATE FUNCTION flubot_guard_class_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 target := CASE WHEN TG_OP='DELETE' THEN OLD.class_id ELSE NEW.class_id END;
 PERFORM 1 FROM classes WHERE id=target FOR UPDATE;
 IF flubot_membership_locked(target) OR EXISTS(SELECT 1 FROM posttest_releases WHERE class_id=target) THEN
  RAISE EXCEPTION 'Class schedule locked' USING ERRCODE='55000',CONSTRAINT='class_membership_locked';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF TG_OP='UPDATE' AND (NEW.class_id,NEW.run_id,NEW.legacy) IS DISTINCT FROM (OLD.class_id,OLD.run_id,OLD.legacy) THEN
  RAISE EXCEPTION 'Schedule scope is immutable';
 END IF;
 IF TG_OP='INSERT' AND NEW.legacy THEN RAISE EXCEPTION 'Legacy schedules are migration-only'; END IF;
 IF NEW.pre_opens IS NULL OR NEW.pre_closes IS NULL OR NEW.learning_opens IS NULL OR NEW.learning_closes IS NULL OR NEW.post_opens IS NULL OR NEW.post_closes IS NULL
 OR NEW.pre_opens<=clock_timestamp() OR NEW.pre_closes>NEW.learning_opens OR NEW.learning_closes>NEW.post_opens THEN
  RAISE EXCEPTION 'Invalid class schedule' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER membership_mutex BEFORE INSERT OR UPDATE OR DELETE ON class_schedules FOR EACH STATEMENT EXECUTE FUNCTION flubot_membership_mutex();
--> statement-breakpoint
CREATE TRIGGER class_schedule_guard BEFORE INSERT OR UPDATE OR DELETE ON class_schedules FOR EACH ROW EXECUTE FUNCTION flubot_guard_class_schedule();
--> statement-breakpoint
CREATE FUNCTION flubot_guard_release_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM class_schedules s JOIN assessment_configs a ON a.run_id=s.run_id AND a.phase='POST'
 WHERE s.class_id=NEW.class_id AND a.id=NEW.config_id AND NEW.opens_at>=s.post_opens AND NEW.closes_at<=s.post_closes) THEN
 RAISE EXCEPTION 'Release outside class schedule' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER release_scope BEFORE INSERT ON posttest_releases FOR EACH ROW EXECUTE FUNCTION flubot_guard_release_scope();
--> statement-breakpoint
CREATE FUNCTION flubot_preserve_enrollment_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (NEW.class_id,NEW.research_run_id,NEW.account_id,NEW.study_group) IS DISTINCT FROM (OLD.class_id,OLD.research_run_id,OLD.account_id,OLD.study_group) THEN
 IF EXISTS(SELECT 1 FROM monitoring_notes WHERE enrollment_id=OLD.id) OR EXISTS(SELECT 1 FROM participant_identities WHERE enrollment_id=OLD.id) THEN
 RAISE EXCEPTION 'Enrollment has history' USING ERRCODE='55000',CONSTRAINT='class_membership_locked'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER enrollment_history BEFORE UPDATE OR DELETE ON enrollments FOR EACH ROW EXECUTE FUNCTION flubot_preserve_enrollment_history();
--> statement-breakpoint
CREATE TRIGGER membership_mutex BEFORE UPDATE OR DELETE ON classes FOR EACH STATEMENT EXECUTE FUNCTION flubot_membership_mutex();
--> statement-breakpoint
UPDATE classes SET membership_locked=true WHERE flubot_membership_locked(id);
