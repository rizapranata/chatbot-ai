import {
  pgTable,
  uuid,
  text,
  jsonb,
  integer,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { researchRuns } from "./schema";
import { learningSessions } from "./learning-schema";

export const dialogueConfigs = pgTable("dialogue_configs", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .unique()
    .references(() => researchRuns.id),
  payload: jsonb("payload").notNull(),
  unavailableSince: timestamp("unavailable_since", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const dialogueTurns = pgTable(
  "dialogue_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => learningSessions.id),
    commandId: uuid("command_id").notNull(),
    commandHash: text("command_hash").notNull(),
    revision: integer("revision").notNull(),
    questionId: text("question_id").notNull(),
    message: text("message").notNull(),
    status: text("status").notNull(),
    reply: text("reply"),
    mode: text("mode"),
    audit: jsonb("audit").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
  },
  (t) => [unique("dialogue_idempotency").on(t.sessionId, t.commandId)],
);
