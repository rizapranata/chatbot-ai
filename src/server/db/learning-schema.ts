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
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { enrollments, researchRuns } from "./schema";
import { assessmentAttempts } from "./assessment-schema";
import type { LearningPackage, ConceptPlan } from "../learning/plan";
import type { LearningState } from "../learning/machine";

export const learningConfigs = pgTable(
  "learning_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .unique()
      .references(() => researchRuns.id),
    fixture: boolean("fixture").notNull(),
    payload: jsonb("payload").$type<LearningPackage>().notNull(),
    opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
    closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
    meetingWindows: jsonb("meeting_windows").$type<import("../research/protocol").Meeting[]>(),
  },
  (t) => [
    check("learning_window", sql`${t.closesAt}>${t.opensAt}`),
    check("learning_fixture_matches_payload", sql`${t.fixture}=(${t.payload}->>'fixture')::boolean`),
  ],
);

export const learningSessions = pgTable(
  "learning_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .unique()
      .references(() => enrollments.id),
    pretestId: uuid("pretest_id")
      .notNull()
      .references(() => assessmentAttempts.id),
    configId: uuid("config_id")
      .notNull()
      .references(() => learningConfigs.id),
    plan: jsonb("plan").$type<ConceptPlan[]>().notNull(),
    state: jsonb("state").$type<LearningState>().notNull(),
    revision: integer("revision").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [check("learning_revision", sql`${t.revision}>=0`)],
);

export const learningEvents = pgTable(
  "learning_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => learningSessions.id),
    commandId: uuid("command_id").notNull(),
    commandHash: text("command_hash").notNull(),
    revision: integer("revision").notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("learning_command_unique").on(t.sessionId, t.commandId),
    unique("learning_event_revision").on(t.sessionId, t.revision),
  ],
);
