import { sql } from "drizzle-orm";
import { fixtureIds as ids } from "../fixtures/development/foundation";
import { createDatabase } from "../src/server/db/connection";
import { verifyDatabase } from "../src/server/db/readiness";
import {
  accounts,
  classes,
  enrollments,
  participationSessions,
  researchRuns,
} from "../src/server/db/schema";
import { developmentEnvironment } from "./environment";

async function main() {
  const env = developmentEnvironment();
  const database = createDatabase(env);
  try {
    await verifyDatabase(database, env);
    await database.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(70418001)`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(872110)`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(872111)`);
      for (const table of [
        accounts,
        researchRuns,
        classes,
        enrollments,
        participationSessions,
      ]) {
        const rows = await tx
          .select()
          .from(table)
          .where(sql`${table.isFixture} = false`)
          .limit(1);
        if (rows.length)
          throw new Error(
            "Fixtures require a database containing only fixtures.",
          );
      }
      await tx
        .insert(accounts)
        .values([
          {
            id: ids.teacher,
            username: "fixture-teacher",
            role: "TEACHER",
            isFixture: true,
          },
          {
            id: ids.student,
            username: "fixture-student",
            role: "STUDENT",
            isFixture: true,
          },
          {
            id: ids.researcher,
            username: "fixture-researcher",
            role: "RESEARCHER",
            isFixture: true,
          },
        ])
        .onConflictDoNothing({ target: accounts.id });
      await tx
        .insert(researchRuns)
        .values({ id: ids.run, code: "FIXTURE-RUN", isFixture: true })
        .onConflictDoNothing({ target: researchRuns.id });
      await tx
        .insert(classes)
        .values({
          id: ids.classroom,
          researchRunId: ids.run,
          teacherAccountId: ids.teacher,
          code: "FIXTURE-CLASS",
          isFixture: true,
        })
        .onConflictDoNothing({ target: classes.id });
      // BEFORE INSERT guards run even for ON CONFLICT DO NOTHING. A replay
      // must not attempt membership changes after the participation row locks it.
      const existingEnrollment = await tx.select({ id: enrollments.id }).from(enrollments)
        .where(sql`${enrollments.id} = ${ids.enrollment}`).limit(1);
      if (!existingEnrollment.length) await tx
        .insert(enrollments)
        .values({
          id: ids.enrollment,
          accountId: ids.student,
          classId: ids.classroom,
          researchRunId: ids.run,
          group: "EXPERIMENTAL",
          isFixture: true,
        })
        .onConflictDoNothing({ target: enrollments.id });
      await tx
        .insert(participationSessions)
        .values({
          id: ids.session,
          enrollmentId: ids.enrollment,
          researchRunId: ids.run,
          isFixture: true,
        })
        .onConflictDoNothing({ target: participationSessions.id });
    });
    console.log(
      "DEVELOPMENT fixture loaded; no login credentials or active research run created.",
    );
  } finally {
    await database.pool.end();
  }
}
main().catch(() => {
  console.error(
    "Fixture import refused or failed. Check DEVELOPMENT mode, local database, environment marker and fixture-only data.",
  );
  process.exitCode = 1;
});
