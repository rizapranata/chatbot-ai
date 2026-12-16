ALTER TABLE "research_runs" ADD COLUMN "protocol_version" text;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "protocol_version" text;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "shuffle_seed" text;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "option_order" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_configs" ADD COLUMN "meeting_windows" jsonb;--> statement-breakpoint
CREATE FUNCTION flubot_protocol_pin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='research_runs' THEN
  IF NEW.protocol_version IS DISTINCT FROM OLD.protocol_version THEN
   RAISE EXCEPTION 'Run protocol immutable';
  END IF;
 ELSE
  IF NEW.protocol_version IS DISTINCT FROM OLD.protocol_version OR
     NEW.shuffle_seed IS DISTINCT FROM OLD.shuffle_seed OR
     NEW.option_order IS DISTINCT FROM OLD.option_order THEN
   RAISE EXCEPTION 'Attempt protocol and option order immutable';
  END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER research_protocol_pin BEFORE UPDATE ON research_runs FOR EACH ROW EXECUTE FUNCTION flubot_protocol_pin();
--> statement-breakpoint
CREATE TRIGGER attempt_protocol_pin BEFORE UPDATE ON assessment_attempts FOR EACH ROW EXECUTE FUNCTION flubot_protocol_pin();
--> statement-breakpoint
CREATE FUNCTION flubot_experimental_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM research_runs WHERE id=NEW.research_run_id AND protocol_version='confirmation-2026-12-15') AND
    (NEW.study_group<>'EXPERIMENTAL' OR NEW.is_fixture) THEN
  RAISE EXCEPTION 'Approved protocol requires non-fixture experimental enrollment';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER research_enrollment_group BEFORE INSERT OR UPDATE ON enrollments FOR EACH ROW EXECUTE FUNCTION flubot_experimental_only();
