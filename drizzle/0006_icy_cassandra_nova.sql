CREATE TABLE "dialogue_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"unavailable_since" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dialogue_configs_run_id_unique" UNIQUE("run_id")
);
--> statement-breakpoint
CREATE TABLE "dialogue_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"command_hash" text NOT NULL,
	"revision" integer NOT NULL,
	"question_id" text NOT NULL,
	"message" text NOT NULL,
	"status" text NOT NULL,
	"reply" text,
	"mode" text,
	"audit" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	CONSTRAINT "dialogue_idempotency" UNIQUE("session_id","command_id")
);
--> statement-breakpoint
ALTER TABLE "dialogue_configs" ADD CONSTRAINT "dialogue_configs_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dialogue_turns" ADD CONSTRAINT "dialogue_turns_session_id_learning_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."learning_sessions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX dialogue_queue ON dialogue_turns(status,created_at);
CREATE UNIQUE INDEX dialogue_one_pending ON dialogue_turns(session_id) WHERE status IN ('QUEUED','RUNNING');
ALTER TABLE dialogue_turns ADD CONSTRAINT dialogue_status CHECK(status IN ('QUEUED','RUNNING','DONE','CANCELLED','STALE','EXPIRED'));
--> statement-breakpoint
CREATE FUNCTION guard_dialogue_config() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'dialogue config immutable'; END IF;
 IF NEW.id<>OLD.id OR NEW.run_id<>OLD.run_id OR NEW.payload<>OLD.payload OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'dialogue config immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dialogue_config_guard BEFORE UPDATE OR DELETE ON dialogue_configs FOR EACH ROW EXECUTE FUNCTION guard_dialogue_config();
--> statement-breakpoint
CREATE FUNCTION guard_dialogue_turn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'dialogue audit immutable'; END IF;
 IF OLD.status NOT IN ('QUEUED','RUNNING') THEN RAISE EXCEPTION 'final dialogue immutable'; END IF;
 IF (NEW.id,NEW.session_id,NEW.command_id,NEW.command_hash,NEW.revision,NEW.question_id,NEW.message,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.session_id,OLD.command_id,OLD.command_hash,OLD.revision,OLD.question_id,OLD.message,OLD.created_at) THEN RAISE EXCEPTION 'dialogue input immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dialogue_turn_guard BEFORE UPDATE OR DELETE ON dialogue_turns FOR EACH ROW EXECUTE FUNCTION guard_dialogue_turn();
