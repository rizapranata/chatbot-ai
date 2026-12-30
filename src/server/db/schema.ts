import { authUser } from "./auth-schema";
export * from "./auth-schema";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const appMode = pgEnum("app_mode", ["DEVELOPMENT", "RESEARCH"]);
export const accountRole = pgEnum("account_role", [
  "STUDENT",
  "TEACHER",
  "RESEARCHER",
  "ADMIN",
]);
export const studyGroup = pgEnum("study_group", ["EXPERIMENTAL", "CONTROL"]);
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// A database belongs to exactly one environment; changing APP_MODE cannot relabel it.
export const databaseEnvironment = pgTable(
  "database_environment",
  {
    id: integer("id").primaryKey().default(1),
    mode: appMode("mode").notNull(),
    createdAt: createdAt(),
  },
  (t) => [check("database_environment_singleton", sql`${t.id} = 1`)],
);

// Domain identity/permissions remain separate from library credentials and sessions.
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    username: text("username").notNull(),
    authUserId: text("auth_user_id")
      .unique()
      .references(() => authUser.id, { onDelete: "restrict" }),
    enabled: boolean("enabled").notNull().default(true),
    role: accountRole("role").notNull(),
    isFixture: boolean("is_fixture").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("accounts_username_unique").on(t.username),
    check(
      "accounts_username_normalized",
      sql`${t.username} ~ '^[a-z0-9][a-z0-9._-]{2,63}$'`,
    ),
  ],
);

export const researchRuns = pgTable(
  "research_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    status: text("status").notNull().default("DRAFT"),
    protocolVersion: text("protocol_version"),
    isFixture: boolean("is_fixture").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    // Deliberately no ACTIVE state until content/config/decision gates exist.
    check("research_runs_draft_only", sql`${t.status} = 'DRAFT'`),
  ],
);

export const classes = pgTable(
  "classes",
  {
    membershipLocked: boolean("membership_locked").notNull().default(false),
    name: text("name"),
    id: uuid("id").primaryKey().defaultRandom(),
    researchRunId: uuid("research_run_id")
      .notNull()
      .references(() => researchRuns.id, { onDelete: "restrict" }),
    code: text("code").notNull(),
    teacherAccountId: uuid("teacher_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    isFixture: boolean("is_fixture").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    unique("classes_run_code_unique").on(t.researchRunId, t.code),
    unique("classes_id_run_unique").on(t.id, t.researchRunId),
  ],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    classId: uuid("class_id").notNull(),
    researchRunId: uuid("research_run_id").notNull(),
    group: studyGroup("study_group").notNull(),
    isFixture: boolean("is_fixture").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.classId, t.researchRunId],
      foreignColumns: [classes.id, classes.researchRunId],
    }),
    unique("enrollments_account_run_unique").on(t.accountId, t.researchRunId),
    unique("enrollments_id_run_unique").on(t.id, t.researchRunId),
  ],
);

// Participation record, NOT a login session or a learning-stage implementation.
export const participationSessions = pgTable(
  "participation_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id").notNull(),
    researchRunId: uuid("research_run_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    isFixture: boolean("is_fixture").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.enrollmentId, t.researchRunId],
      foreignColumns: [enrollments.id, enrollments.researchRunId],
    }),
    unique("sessions_enrollment_unique").on(t.enrollmentId),
    check(
      "sessions_time_order",
      sql`${t.endedAt} IS NULL OR (${t.startedAt} IS NOT NULL AND ${t.endedAt} >= ${t.startedAt})`,
    ),
  ],
);

export * from "./assessment-schema";

export * from "./learning-schema";

export * from "./material-schema";

export * from "./dialogue-schema";

export * from "./posttest-schema";

export * from "./monitoring-schema";
export * from "./material-management-schema";

// Successful trusted-operator mutations only; never store passwords or request bodies.
export const provisioningAudits = pgTable("provisioning_audits", {
  id: uuid("id").primaryKey().defaultRandom(),
  channel: text("channel").notNull().default("OPERATOR_CLI"),
  action: text("action").notNull(),
  subjectId: uuid("subject_id").notNull(),
  fixture: boolean("fixture").notNull(),
  details: jsonb("details").notNull(),
  createdAt: createdAt(),
});

// Time belongs to an existing research class; configuration remains shared by run.
export const classSchedules = pgTable("class_schedules", {
  classId: uuid("class_id").primaryKey(),
  runId: uuid("run_id").notNull(),
  preOpens: timestamp("pre_opens", {withTimezone:true}),
  preCloses: timestamp("pre_closes", {withTimezone:true}),
  learningOpens: timestamp("learning_opens", {withTimezone:true}),
  learningCloses: timestamp("learning_closes", {withTimezone:true}),
  meetingWindows: jsonb("meeting_windows"),
  postOpens: timestamp("post_opens", {withTimezone:true}),
  postCloses: timestamp("post_closes", {withTimezone:true}),
  revision: integer("revision").notNull().default(1),
  legacy: boolean("legacy").notNull().default(false),
  createdBy: uuid("created_by").references(() => accounts.id),
  updatedBy: uuid("updated_by").references(() => accounts.id),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, t => [
  foreignKey({columns:[t.classId,t.runId],foreignColumns:[classes.id,classes.researchRunId]}),
  ...[[t.preOpens,t.preCloses,"pre"],[t.learningOpens,t.learningCloses,"learning"],[t.postOpens,t.postCloses,"post"]].map(([a,b,n]) => check(`class_schedule_${n}_window`,sql`(${a} IS NULL AND ${b} IS NULL) OR (${a} IS NOT NULL AND ${b} IS NOT NULL AND ${b}>${a})`)),
]);
