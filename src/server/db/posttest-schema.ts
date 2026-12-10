import { pgTable, uuid, timestamp, jsonb, text, integer, unique, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { accounts, classes, researchRuns } from './schema';
import { assessmentConfigs, assessmentAttempts, instrumentVersions } from './assessment-schema';
export const posttestReleases = pgTable('posttest_releases', {
 id: uuid('id').primaryKey().defaultRandom(), classId: uuid('class_id').notNull().unique().references(()=>classes.id),
 configId: uuid('config_id').notNull().references(()=>assessmentConfigs.id), actorId:uuid('actor_id').notNull().references(()=>accounts.id),
 opensAt:timestamp('opens_at',{withTimezone:true}).notNull(), closesAt:timestamp('closes_at',{withTimezone:true}).notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[check('posttest_release_window',sql`${t.closesAt}>${t.opensAt}`)]);
export const posttestPackages = pgTable('posttest_packages', {
 id:uuid('id').primaryKey().defaultRandom(), runId:uuid('run_id').notNull().references(()=>researchRuns.id),
 instrumentId:uuid('instrument_id').notNull().references(()=>instrumentVersions.id),
 version:text('version').notNull(), payload:jsonb('payload').notNull(), checksum:text('checksum').notNull(),
 createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('posttest_package_run').on(t.runId)]);
export const followupAttempts = pgTable('followup_attempts', {
 id:uuid('id').primaryKey().defaultRandom(), posttestId:uuid('posttest_id').notNull().references(()=>assessmentAttempts.id),
 packageId:uuid('package_id').notNull().references(()=>posttestPackages.id), concept:text('concept').notNull(),
 itemOrder:jsonb('item_order').notNull(), responses:jsonb('responses').notNull().default({}), currentIndex:integer('current_index').notNull().default(0), revision:integer('revision').notNull().default(0),
 startedAt:timestamp('started_at',{withTimezone:true}).notNull(), deadline:timestamp('deadline',{withTimezone:true}).notNull(),
 status:text('status').notNull().default('OPEN'), results:jsonb('results'), finalizedAt:timestamp('finalized_at',{withTimezone:true}),
},t=>[unique('one_followup_per_concept').on(t.posttestId,t.concept),check('followup_index',sql`${t.currentIndex} BETWEEN 0 AND 1`),check('followup_order',sql`jsonb_array_length(${t.itemOrder})=2`),check('followup_concept',sql`${t.concept} IN ('HYDROSTATIC','PASCAL','ARCHIMEDES')`),check('followup_deadline',sql`${t.deadline}>${t.startedAt}`),check('followup_status',sql`${t.status} IN ('OPEN','SUBMITTED','TIMED_OUT')`),check('followup_final',sql`(${t.status}='OPEN' AND ${t.results} IS NULL AND ${t.finalizedAt} IS NULL) OR (${t.status}<>'OPEN' AND ${t.results} IS NOT NULL AND ${t.finalizedAt} IS NOT NULL)`)]);
