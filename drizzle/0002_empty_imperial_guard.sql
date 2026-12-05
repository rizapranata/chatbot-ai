CREATE TABLE "assessment_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"phase" text NOT NULL,
	"instrument_id" uuid NOT NULL,
	"item_order" jsonb NOT NULL,
	"responses" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"current_index" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"results" jsonb,
	"finalized_at" timestamp with time zone,
	CONSTRAINT "attempt_enrollment_phase" UNIQUE("enrollment_id","phase"),
	CONSTRAINT "attempt_phase" CHECK ("assessment_attempts"."phase" IN ('PRE','POST')),
	CONSTRAINT "attempt_status" CHECK ("assessment_attempts"."status" IN ('OPEN','SUBMITTED','TIMED_OUT')),
	CONSTRAINT "attempt_index" CHECK ("assessment_attempts"."current_index" BETWEEN 0 AND 14),
	CONSTRAINT "attempt_revision" CHECK ("assessment_attempts"."revision">=0),
	CONSTRAINT "attempt_order_length" CHECK (jsonb_array_length("assessment_attempts"."item_order")=15),
	CONSTRAINT "attempt_deadline" CHECK ("assessment_attempts"."deadline">"assessment_attempts"."started_at"),
	CONSTRAINT "attempt_final" CHECK (("assessment_attempts"."status"='OPEN' AND "assessment_attempts"."results" IS NULL AND "assessment_attempts"."finalized_at" IS NULL) OR ("assessment_attempts"."status"<>'OPEN' AND "assessment_attempts"."results" IS NOT NULL AND "assessment_attempts"."finalized_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "assessment_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"phase" text NOT NULL,
	"instrument_id" uuid NOT NULL,
	"duration_seconds" integer NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assessment_config_phase" UNIQUE("run_id","phase"),
	CONSTRAINT "config_phase" CHECK ("assessment_configs"."phase" IN ('PRE','POST')),
	CONSTRAINT "config_duration" CHECK ("assessment_configs"."duration_seconds">0),
	CONSTRAINT "config_window" CHECK ("assessment_configs"."closes_at">"assessment_configs"."opens_at")
);
--> statement-breakpoint
CREATE TABLE "instrument_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer NOT NULL,
	"checksum" text NOT NULL,
	"status" text NOT NULL,
	"fixture" boolean NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instrument_code_version" UNIQUE("code","version"),
	CONSTRAINT "instrument_status" CHECK ("instrument_versions"."status" IN ('DRAFT','VALIDATED'))
);
--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_instrument_id_instrument_versions_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instrument_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_configs" ADD CONSTRAINT "assessment_configs_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_configs" ADD CONSTRAINT "assessment_configs_instrument_id_instrument_versions_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instrument_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempt_deadline_idx" ON "assessment_attempts" USING btree ("status","deadline");--> statement-breakpoint
CREATE FUNCTION flubot_immutable_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable version/configuration'; END $$;
--> statement-breakpoint
CREATE TRIGGER instrument_immutable BEFORE UPDATE OR DELETE ON instrument_versions FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER config_immutable BEFORE UPDATE OR DELETE ON assessment_configs FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE FUNCTION flubot_attempt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Attempt deletion prohibited'; END IF;
 IF OLD.status <> 'OPEN' THEN RAISE EXCEPTION 'Final result immutable'; END IF;
 IF NEW.id<>OLD.id OR NEW.enrollment_id<>OLD.enrollment_id OR NEW.phase<>OLD.phase OR NEW.instrument_id<>OLD.instrument_id OR NEW.item_order<>OLD.item_order OR NEW.started_at<>OLD.started_at OR NEW.deadline<>OLD.deadline THEN
  RAISE EXCEPTION 'Attempt identity/order/deadline immutable';
 END IF;
 IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Revision must increment'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER attempt_guard BEFORE UPDATE OR DELETE ON assessment_attempts FOR EACH ROW EXECUTE FUNCTION flubot_attempt_guard();
