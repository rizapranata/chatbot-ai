CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "material_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"index_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"page" integer NOT NULL,
	"ordinal" integer NOT NULL,
	"content" text NOT NULL,
	"concept" text NOT NULL,
	"stages" jsonb NOT NULL,
	"embedding" vector NOT NULL,
	CONSTRAINT "material_chunk_slot" UNIQUE("index_id","document_id","page","ordinal")
);
--> statement-breakpoint
CREATE TABLE "material_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"checksum" text NOT NULL,
	"fixture" boolean NOT NULL,
	"purpose" text NOT NULL,
	"status" text NOT NULL,
	"metadata" jsonb NOT NULL,
	"pages" jsonb NOT NULL,
	"review" jsonb,
	"imported_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "material_code_version" UNIQUE("code","version")
);
--> statement-breakpoint
CREATE TABLE "material_indexes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer NOT NULL,
	"model" text NOT NULL,
	"digest" text NOT NULL,
	"dimensions" integer NOT NULL,
	"fixture" boolean NOT NULL,
	"manifest" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "material_index_version" UNIQUE("code","version")
);
--> statement-breakpoint
CREATE TABLE "material_search_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"index_id" uuid,
	"query" text NOT NULL,
	"status" text NOT NULL,
	"results" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run_material_indexes" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"index_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "material_chunks" ADD CONSTRAINT "material_chunks_index_id_material_indexes_id_fk" FOREIGN KEY ("index_id") REFERENCES "public"."material_indexes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_chunks" ADD CONSTRAINT "material_chunks_document_id_material_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."material_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_search_audits" ADD CONSTRAINT "material_search_audits_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_search_audits" ADD CONSTRAINT "material_search_audits_index_id_material_indexes_id_fk" FOREIGN KEY ("index_id") REFERENCES "public"."material_indexes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_material_indexes" ADD CONSTRAINT "run_material_indexes_run_id_research_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."research_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_material_indexes" ADD CONSTRAINT "run_material_indexes_index_id_material_indexes_id_fk" FOREIGN KEY ("index_id") REFERENCES "public"."material_indexes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE material_indexes ADD CONSTRAINT material_dimension CHECK(dimensions BETWEEN 1 AND 2000);
--> statement-breakpoint
ALTER TABLE material_documents ADD CONSTRAINT material_status CHECK(status IN ('NEEDS_REVIEW','EXTRACTION_FAILED','PUBLISHED'));
--> statement-breakpoint
CREATE FUNCTION flubot_material_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.status<>'NEEDS_REVIEW' OR NEW.status<>'PUBLISHED' OR NEW.purpose<>'MATERIAL' OR NEW.review IS NULL OR NEW.published_at IS NULL OR (to_jsonb(NEW)-'status'-'review'-'published_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'review'-'published_at') THEN RAISE EXCEPTION 'Material immutable except reviewed publication'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER material_document_guard BEFORE UPDATE OR DELETE ON material_documents FOR EACH ROW EXECUTE FUNCTION flubot_material_document_guard();
--> statement-breakpoint
CREATE TRIGGER material_index_immutable BEFORE UPDATE OR DELETE ON material_indexes FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER material_chunk_immutable BEFORE UPDATE OR DELETE ON material_chunks FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER material_binding_immutable BEFORE UPDATE OR DELETE ON run_material_indexes FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE TRIGGER material_audit_immutable BEFORE UPDATE OR DELETE ON material_search_audits FOR EACH ROW EXECUTE FUNCTION flubot_immutable_version();
--> statement-breakpoint
CREATE FUNCTION flubot_material_chunk_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM material_indexes i JOIN material_documents d ON d.id=NEW.document_id WHERE i.id=NEW.index_id AND vector_dims(NEW.embedding)=i.dimensions AND d.status='PUBLISHED' AND d.purpose='MATERIAL' AND d.fixture=i.fixture AND i.manifest->'documentIds' @> to_jsonb(NEW.document_id::text)) OR EXISTS(SELECT 1 FROM run_material_indexes WHERE index_id=NEW.index_id) THEN RAISE EXCEPTION 'Invalid or already bound corpus'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER material_chunk_guard BEFORE INSERT ON material_chunks FOR EACH ROW EXECUTE FUNCTION flubot_material_chunk_guard();
