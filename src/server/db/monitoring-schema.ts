import {
  pgTable,
  uuid,
  text,
  timestamp,
  unique,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { accounts, enrollments } from "./schema";

// Separate identity linkage; never joined into monitoring or default exports.
export const participantIdentities = pgTable("participant_identities", {
  enrollmentId: uuid("enrollment_id")
    .primaryKey()
    .references(() => enrollments.id),
  name: text("name").notNull(),
  updatedBy: uuid("updated_by")
    .notNull()
    .references(() => accounts.id),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const monitoringNotes = pgTable(
  "monitoring_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => accounts.id),
    commandId: uuid("command_id").notNull(),
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("monitoring_note_command").on(t.actorId, t.commandId),
    check(
      "monitoring_note_kind",
      sql`${t.kind} IN ('TECHNICAL','INCIDENT','CONCEPT_ASSISTANCE')`,
    ),
    check("monitoring_note_length", sql`length(${t.body}) BETWEEN 1 AND 2000`),
  ],
);
