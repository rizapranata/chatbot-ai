CREATE TABLE "material_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"code" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"purpose" text NOT NULL,
	"checksum" text NOT NULL,
	"status" text DEFAULT 'EXTRACTING' NOT NULL,
	"pages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"page_map" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"review" jsonb,
	"revision" integer DEFAULT 0 NOT NULL,
	"document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "material_draft_command" UNIQUE("actor_id","command_id"),
	CONSTRAINT "material_draft_version" UNIQUE("code","version"),
	CONSTRAINT "material_draft_status" CHECK ("material_drafts"."status" IN ('EXTRACTING','EXTRACTION_FAILED','DRAFT','PUBLISHING','PUBLISHED'))
);
--> statement-breakpoint
CREATE TABLE "material_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "material_job_command" UNIQUE("actor_id","command_id"),
	CONSTRAINT "material_job_kind" CHECK ("material_jobs"."kind" IN ('EXTRACT','PUBLISH','INDEX','BIND')),
	CONSTRAINT "material_job_status" CHECK ("material_jobs"."status" IN ('QUEUED','RUNNING','FAILED','SUCCEEDED'))
);
--> statement-breakpoint
ALTER TABLE "material_drafts" ADD CONSTRAINT "material_drafts_actor_id_accounts_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_jobs" ADD CONSTRAINT "material_jobs_actor_id_accounts_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;