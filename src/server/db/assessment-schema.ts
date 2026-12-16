import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { enrollments, researchRuns } from "./schema";
import type { Instrument } from "../assessment/instrument";
import type { TierResponse } from "../../features/assessment/contracts";
import type { Results } from "../assessment/scoring";

export const instrumentVersions = pgTable(
  "instrument_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    version: integer("version").notNull(),
    checksum: text("checksum").notNull(),
    status: text("status").notNull(),
    fixture: boolean("fixture").notNull(),
    payload: jsonb("payload").$type<Instrument>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("instrument_code_version").on(t.code, t.version),
    check("instrument_status", sql`${t.status} IN ('DRAFT','VALIDATED')`),
  ],
);

export const assessmentConfigs = pgTable(
  "assessment_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => researchRuns.id),
    phase: text("phase").notNull(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instrumentVersions.id),
    allowOwnerDraft: boolean("allow_owner_draft").notNull().default(false),
    durationSeconds: integer("duration_seconds").notNull(),
    opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
    closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    unique("assessment_config_phase").on(t.runId, t.phase),
    check("config_phase", sql`${t.phase} IN ('PRE','POST')`),
    check("config_duration", sql`${t.durationSeconds}>0`),
    check("config_window", sql`${t.closesAt}>${t.opensAt}`),
  ],
);

export const assessmentAttempts = pgTable(
  "assessment_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id),
    phase: text("phase").notNull(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => instrumentVersions.id),
    itemOrder: jsonb("item_order").$type<string[]>().notNull(),
    protocolVersion: text("protocol_version"),
    shuffleSeed: text("shuffle_seed"),
    optionOrder: jsonb("option_order").$type<import("../research/protocol").OptionOrder>().notNull().default({}),
    responses: jsonb("responses")
      .$type<Record<string, TierResponse>>()
      .notNull()
      .default({}),
    treatmentSnapshot: jsonb("treatment_snapshot").$type<import("../assessment/posttest-policy").TreatmentSnapshot>(),
    scoringVersion: text("scoring_version").notNull().default("v2"),
    currentIndex: integer("current_index").notNull().default(0),
    revision: integer("revision").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    deadline: timestamp("deadline", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("OPEN"),
    results: jsonb("results").$type<Results>(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  },
  (t) => [
    unique("attempt_enrollment_phase").on(t.enrollmentId, t.phase),
    index("attempt_deadline_idx").on(t.status, t.deadline),
    check("attempt_scoring_version", sql`${t.scoringVersion} IN ('v1','v2')`),
    check("attempt_phase", sql`${t.phase} IN ('PRE','POST')`),
    check(
      "attempt_status",
      sql`${t.status} IN ('OPEN','SUBMITTED','TIMED_OUT')`,
    ),
    check("attempt_index", sql`${t.currentIndex} BETWEEN 0 AND 14`),
    check("attempt_revision", sql`${t.revision}>=0`),
    check("attempt_order_length", sql`jsonb_array_length(${t.itemOrder})=15`),
    check("attempt_deadline", sql`${t.deadline}>${t.startedAt}`),
    check(
      "attempt_final",
      sql`(${t.status}='OPEN' AND ${t.results} IS NULL AND ${t.finalizedAt} IS NULL) OR (${t.status}<>'OPEN' AND ${t.results} IS NOT NULL AND ${t.finalizedAt} IS NOT NULL)`,
    ),
  ],
);
