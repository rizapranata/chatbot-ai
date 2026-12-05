ALTER TABLE "assessment_attempts" ADD COLUMN "scoring_version" text DEFAULT 'v1' NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_configs" ADD COLUMN "allow_owner_draft" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "attempt_scoring_version" CHECK ("assessment_attempts"."scoring_version" IN ('v1','v2'));
--> statement-breakpoint
-- Existing attempts (including open attempts) keep v1; only new attempts use v2.
ALTER TABLE assessment_attempts ALTER COLUMN scoring_version SET DEFAULT 'v2';
--> statement-breakpoint
CREATE FUNCTION flubot_scoring_version_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.scoring_version IS DISTINCT FROM OLD.scoring_version THEN
  RAISE EXCEPTION 'Attempt scoring version immutable';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER scoring_version_guard BEFORE UPDATE ON assessment_attempts FOR EACH ROW EXECUTE FUNCTION flubot_scoring_version_guard();
