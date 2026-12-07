import {
  pgTable,
  uuid,
  text,
  integer,
  jsonb,
  boolean,
  timestamp,
  unique,
  customType,
} from "drizzle-orm/pg-core";
import { researchRuns } from "./schema";

const time = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const vector = customType<{ data: string }>({ dataType: () => "vector" });

export const materialDocuments = pgTable(
  "material_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    checksum: text("checksum").notNull(),
    fixture: boolean("fixture").notNull(),
    purpose: text("purpose").notNull(),
    status: text("status").notNull(),
    metadata: jsonb("metadata").notNull(),
    pages: jsonb("pages").notNull(),
    review: jsonb("review"),
    importedBy: text("imported_by").notNull(),
    createdAt: time(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [unique("material_code_version").on(t.code, t.version)],
);

export const materialIndexes = pgTable(
  "material_indexes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    version: integer("version").notNull(),
    model: text("model").notNull(),
    digest: text("digest").notNull(),
    dimensions: integer("dimensions").notNull(),
    fixture: boolean("fixture").notNull(),
    manifest: jsonb("manifest").notNull(),
    createdAt: time(),
  },
  (t) => [unique("material_index_version").on(t.code, t.version)],
);

export const materialChunks = pgTable(
  "material_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    indexId: uuid("index_id")
      .notNull()
      .references(() => materialIndexes.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => materialDocuments.id),
    page: integer("page").notNull(),
    ordinal: integer("ordinal").notNull(),
    content: text("content").notNull(),
    concept: text("concept").notNull(),
    stages: jsonb("stages").notNull(),
    embedding: vector("embedding").notNull(),
  },
  (t) => [
    unique("material_chunk_slot").on(
      t.indexId,
      t.documentId,
      t.page,
      t.ordinal,
    ),
  ],
);

export const runMaterialIndexes = pgTable("run_material_indexes", {
  runId: uuid("run_id")
    .primaryKey()
    .references(() => researchRuns.id),
  indexId: uuid("index_id")
    .notNull()
    .references(() => materialIndexes.id),
  createdAt: time(),
});

export const materialSearchAudits = pgTable("material_search_audits", {
  id: uuid("id").defaultRandom().primaryKey(),
  runId: uuid("run_id")
    .notNull()
    .references(() => researchRuns.id),
  actorId: uuid("actor_id").notNull(),
  indexId: uuid("index_id").references(() => materialIndexes.id),
  query: text("query").notNull(),
  status: text("status").notNull(),
  results: jsonb("results").notNull(),
  createdAt: time(),
});
