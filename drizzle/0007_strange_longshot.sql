CREATE TABLE "followup_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"posttest_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"concept" text NOT NULL,
	"item_order" jsonb NOT NULL,
	"responses" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"current_index" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"results" jsonb,
	"finalized_at" timestamp with time zone,
	CONSTRAINT "one_followup_per_concept" UNIQUE("posttest_id","concept"),
	CONSTRAINT "followup_index" CHECK ("followup_attempts"."current_index" BETWEEN 0 AND 1),
	CONSTRAINT "followup_order" CHECK (jsonb_array_length("followup_attempts"."item_order")=2),
	CONSTRAINT "followup_concept" CHECK ("followup_attempts"."concept" IN ('HYDROSTATIC','PASCAL','ARCHIMEDES')),
	CONSTRAINT "followup_deadline" CHECK ("followup_attempts"."deadline">"followup_attempts"."started_at"),
	CONSTRAINT "followup_status" CHECK ("followup_attempts"."status" IN ('OPEN','SUBMITTED','TIMED_OUT')),
	CONSTRAINT "followup_final" CHECK (("followup_attempts"."status"='OPEN' AND "followup_attempts"."results" IS NULL AND "followup_attempts"."finalized_at" IS NULL) OR ("followup_attempts"."status"<>'OPEN' AND "followup_attempts"."results" IS NOT NULL AND "followup_attempts"."finalized_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "posttest_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"instrument_id" uuid NOT NULL,
	"version" text NOT NULL,
	"payload" jsonb NOT NULL,
	"checksum" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posttest_package_run" UNIQUE("run_id")
);
--> statement-breakpoint
CREATE TABLE "posttest_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"config_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posttest_releases_class_id_unique" UNIQUE("class_id"),
	CONSTRAINT "posttest_release_window" CHECK ("posttest_releases"."closes_at">"posttest_releases"."opens_at")
);
--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "treatment_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "followup_attempts" ADD CONSTRAINT "followup_attempts_posttest_id_assessment_attempts_id_fk" FOREIGN KEY ("posttest_id") REFERENCES "public"."assessment_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "followup_attempts" ADD CONSTRAINT "followup_attempts_package_id_posttest_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."posttest_packages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posttest_packages" ADD CONSTRAINT "posttest_packages_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posttest_packages" ADD CONSTRAINT "posttest_packages_instrument_id_instrument_versions_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instrument_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posttest_releases" ADD CONSTRAINT "posttest_releases_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posttest_releases" ADD CONSTRAINT "posttest_releases_config_id_assessment_configs_id_fk" FOREIGN KEY ("config_id") REFERENCES "public"."assessment_configs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posttest_releases" ADD CONSTRAINT "posttest_releases_actor_id_accounts_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER posttest_release_immutable BEFORE UPDATE OR DELETE ON posttest_releases FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER posttest_package_immutable BEFORE UPDATE OR DELETE ON posttest_packages FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE FUNCTION flubot_treatment_snapshot_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.treatment_snapshot IS DISTINCT FROM OLD.treatment_snapshot THEN RAISE EXCEPTION 'Treatment snapshot immutable'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER treatment_snapshot_guard BEFORE UPDATE ON assessment_attempts FOR EACH ROW EXECUTE FUNCTION flubot_treatment_snapshot_guard();
--> statement-breakpoint
CREATE FUNCTION flubot_followup_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Followup deletion prohibited'; END IF;
 IF OLD.status<>'OPEN' THEN RAISE EXCEPTION 'Followup result immutable'; END IF;
 IF (NEW.id,NEW.posttest_id,NEW.package_id,NEW.concept,NEW.item_order,NEW.started_at,NEW.deadline) IS DISTINCT FROM (OLD.id,OLD.posttest_id,OLD.package_id,OLD.concept,OLD.item_order,OLD.started_at,OLD.deadline) THEN RAISE EXCEPTION 'Followup identity/order/deadline immutable'; END IF;
 IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Revision must increment'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER followup_guard BEFORE UPDATE OR DELETE ON followup_attempts FOR EACH ROW EXECUTE FUNCTION flubot_followup_guard();
