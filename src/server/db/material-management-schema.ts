import { pgTable, uuid, text, integer, jsonb, timestamp, unique, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { accounts } from './schema';
export const materialDrafts = pgTable('material_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: uuid('actor_id').notNull().references(()=>accounts.id),
  commandId: uuid('command_id').notNull(),
  requestHash: text('request_hash').notNull(),
  code: text('code').notNull(), version: integer('version').notNull(),
  title: text('title').notNull(), purpose: text('purpose').notNull(),
  checksum: text('checksum').notNull(), status: text('status').notNull().default('EXTRACTING'),
  pages: jsonb('pages').notNull().default([]), pageMap: jsonb('page_map').notNull().default([]),
  review: jsonb('review'), revision: integer('revision').notNull().default(0),
  documentId: uuid('document_id'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('material_draft_command').on(t.actorId,t.commandId),unique('material_draft_version').on(t.code,t.version),
check('material_draft_status',sql`${t.status} IN ('EXTRACTING','EXTRACTION_FAILED','DRAFT','PUBLISHING','PUBLISHED')`)]);
export const materialJobs = pgTable('material_jobs', {
 id:uuid('id').primaryKey().defaultRandom(), actorId:uuid('actor_id').notNull().references(()=>accounts.id),
 commandId:uuid('command_id').notNull(), requestHash:text('request_hash').notNull(),
 kind:text('kind').notNull(), payload:jsonb('payload').notNull(),
 status:text('status').notNull().default('QUEUED'), attempts:integer('attempts').notNull().default(0),
 errorCode:text('error_code'), result:jsonb('result'),
 createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
 startedAt:timestamp('started_at',{withTimezone:true}), finishedAt:timestamp('finished_at',{withTimezone:true}),
},t=>[unique('material_job_command').on(t.actorId,t.commandId),
check('material_job_kind',sql`${t.kind} IN ('EXTRACT','PUBLISH','INDEX','BIND')`),
check('material_job_status',sql`${t.status} IN ('QUEUED','RUNNING','FAILED','SUCCEEDED')`)]);
