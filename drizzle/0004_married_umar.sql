CREATE TABLE "learning_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"fixture" boolean NOT NULL,
	"payload" jsonb NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	CONSTRAINT "learning_configs_run_id_unique" UNIQUE("run_id"),
	CONSTRAINT "learning_window" CHECK ("learning_configs"."closes_at">"learning_configs"."opens_at"),
	CONSTRAINT "learning_fixture_only" CHECK ("learning_configs"."fixture"=true)
);
--> statement-breakpoint
CREATE TABLE "learning_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"command_hash" text NOT NULL,
	"revision" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_command_unique" UNIQUE("session_id","command_id"),
	CONSTRAINT "learning_event_revision" UNIQUE("session_id","revision")
);
--> statement-breakpoint
CREATE TABLE "learning_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"pretest_id" uuid NOT NULL,
	"config_id" uuid NOT NULL,
	"plan" jsonb NOT NULL,
	"state" jsonb NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_sessions_enrollment_id_unique" UNIQUE("enrollment_id"),
	CONSTRAINT "learning_revision" CHECK ("learning_sessions"."revision">=0)
);
--> statement-breakpoint
ALTER TABLE "learning_configs" ADD CONSTRAINT "learning_configs_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_events" ADD CONSTRAINT "learning_events_session_id_learning_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."learning_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_pretest_id_assessment_attempts_id_fk" FOREIGN KEY ("pretest_id") REFERENCES "public"."assessment_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_config_id_learning_configs_id_fk" FOREIGN KEY ("config_id") REFERENCES "public"."learning_configs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER learning_config_immutable BEFORE UPDATE OR DELETE ON learning_configs FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER learning_event_immutable BEFORE UPDATE OR DELETE ON learning_events FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE FUNCTION flubot_learning_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text; v jsonb;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Learning history cannot be deleted'; END IF;
 IF OLD.state->>'status'<>'IN_PROGRESS' THEN RAISE EXCEPTION 'Closed learning state immutable'; END IF;
 IF NEW.id<>OLD.id OR NEW.enrollment_id<>OLD.enrollment_id OR NEW.pretest_id<>OLD.pretest_id OR NEW.config_id<>OLD.config_id OR NEW.plan<>OLD.plan OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'Learning origin immutable'; END IF;
 IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Revision must increment'; END IF;
 FOR k,v IN SELECT * FROM jsonb_each(OLD.state->'predictions') LOOP
  IF NEW.state->'predictions'->k IS DISTINCT FROM v THEN RAISE EXCEPTION 'Initial prediction immutable'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER learning_guard BEFORE UPDATE OR DELETE ON learning_sessions FOR EACH ROW EXECUTE FUNCTION flubot_learning_guard();
