CREATE TYPE "public"."account_role" AS ENUM('STUDENT', 'TEACHER', 'RESEARCHER');--> statement-breakpoint
CREATE TYPE "public"."app_mode" AS ENUM('DEVELOPMENT', 'RESEARCH');--> statement-breakpoint
CREATE TYPE "public"."study_group" AS ENUM('EXPERIMENTAL', 'CONTROL');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"role" "account_role" NOT NULL,
	"is_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_username_normalized" CHECK ("accounts"."username" ~ '^[a-z0-9][a-z0-9._-]{2,63}$')
);
--> statement-breakpoint
CREATE TABLE "classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"research_run_id" uuid NOT NULL,
	"code" text NOT NULL,
	"teacher_account_id" uuid NOT NULL,
	"is_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classes_run_code_unique" UNIQUE("research_run_id","code"),
	CONSTRAINT "classes_id_run_unique" UNIQUE("id","research_run_id")
);
--> statement-breakpoint
CREATE TABLE "database_environment" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"mode" "app_mode" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "database_environment_singleton" CHECK ("database_environment"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"research_run_id" uuid NOT NULL,
	"study_group" "study_group" NOT NULL,
	"is_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollments_account_run_unique" UNIQUE("account_id","research_run_id"),
	CONSTRAINT "enrollments_id_run_unique" UNIQUE("id","research_run_id")
);
--> statement-breakpoint
CREATE TABLE "participation_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"research_run_id" uuid NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"is_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_enrollment_unique" UNIQUE("enrollment_id"),
	CONSTRAINT "sessions_time_order" CHECK ("participation_sessions"."ended_at" IS NULL OR ("participation_sessions"."started_at" IS NOT NULL AND "participation_sessions"."ended_at" >= "participation_sessions"."started_at"))
);
--> statement-breakpoint
CREATE TABLE "research_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"is_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_runs_code_unique" UNIQUE("code"),
	CONSTRAINT "research_runs_draft_only" CHECK ("research_runs"."status" = 'DRAFT')
);
--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_research_run_id_research_runs_id_fk" FOREIGN KEY ("research_run_id") REFERENCES "public"."research_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_teacher_account_id_accounts_id_fk" FOREIGN KEY ("teacher_account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_class_id_research_run_id_classes_id_research_run_id_fk" FOREIGN KEY ("class_id","research_run_id") REFERENCES "public"."classes"("id","research_run_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participation_sessions" ADD CONSTRAINT "participation_sessions_enrollment_id_research_run_id_enrollments_id_research_run_id_fk" FOREIGN KEY ("enrollment_id","research_run_id") REFERENCES "public"."enrollments"("id","research_run_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_username_unique" ON "accounts" USING btree ("username");--> statement-breakpoint
-- This migration is executable only through the DEVELOPMENT CLI in Stage 1.
INSERT INTO "database_environment" ("id", "mode") VALUES (1, 'DEVELOPMENT');
