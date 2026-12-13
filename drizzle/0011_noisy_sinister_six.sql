CREATE TABLE "provisioning_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel" text DEFAULT 'OPERATOR_CLI' NOT NULL,
	"action" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"fixture" boolean NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER provisioning_audit_immutable BEFORE UPDATE OR DELETE ON provisioning_audits
FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
